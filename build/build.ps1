#Requires -Version 5.1
<#
    OpenCell-OS - ISO build helper for Windows.

    The ISO itself is produced by Debian live-build, which only runs on Linux.
    This script finds a usable Linux backend on your machine and launches
    build/build-iso.sh there:

      * WSL (any Debian/Ubuntu distribution)
      * Docker Desktop / Docker Engine
      * otherwise it prints what to install

    Examples:
      powershell -ExecutionPolicy Bypass -File build\build.ps1
      powershell -ExecutionPolicy Bypass -File build\build.ps1 -WithRpcs3
      powershell -ExecutionPolicy Bypass -File build\build.ps1 -Docker -WithRpcs3
      powershell -ExecutionPolicy Bypass -File build\build.ps1 -Distro Debian
#>
param(
    [switch]$Docker,
    [switch]$WithRpcs3,
    [switch]$NoClean,
    [ValidateSet('amd64', 'i386')]
    [string]$Arch = 'amd64',
    [string]$Distro = ''
)

$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path

function Fail($message) {
    Write-Host ''
    Write-Host $message -ForegroundColor Yellow
    Write-Host ''
    Write-Host 'See build/README.md for details.' -ForegroundColor DarkGray
    exit 1
}

function Test-Command($name) {
    return [bool](Get-Command $name -ErrorAction SilentlyContinue)
}

$scriptArgs = @()
if ($WithRpcs3) { $scriptArgs += '--with-rpcs3' }
if ($NoClean) { $scriptArgs += '--no-clean' }
if ($Arch -ne 'amd64') { $scriptArgs += @('--arch', $Arch) }
$argLine = ($scriptArgs -join ' ')

Write-Host '== OpenCell-OS ISO builder ==' -ForegroundColor Cyan
Write-Host "project: $Root"

# ---------------------------------------------------------------- WSL ------
function Get-WslDistros {
    if (-not (Test-Command 'wsl.exe')) { return @() }
    try {
        $raw = & wsl.exe -l -q 2>$null
    } catch {
        return @()
    }
    if ($LASTEXITCODE -ne 0) { return @() }
    if (-not $raw) { return @() }
    return @($raw |
        ForEach-Object { ($_ -replace "`0", '').Trim() } |
        Where-Object {
            $_ -and
            $_.Length -lt 64 -and
            $_ -notmatch '\s' -and
            $_ -notmatch '^[A-Z][a-z]+ \(c\)' -and
            $_ -notmatch '^(Usage|Arguments|Options|Copyright|wsl\.exe)' -and
            $_ -notmatch '^--'
        })
}

function Invoke-WslBuild($distroName) {
    $distroArgs = @()
    if ($distroName) { $distroArgs = @('-d', $distroName) }

    $label = if ($distroName) { $distroName } else { 'default' }
    Write-Host "backend: WSL ($label)" -ForegroundColor Green

    $wslRoot = (& wsl.exe @distroArgs -- wslpath -a $Root 2>$null | Out-String).Trim()
    if (-not $wslRoot -or -not $wslRoot.StartsWith('/')) {
        Fail 'WSL is not usable yet. Install a distribution ("wsl --install -d Debian") and reboot.'
    }

    $inner = "set -e; cd '$wslRoot'; command -v lb >/dev/null 2>&1 || { echo 'live-build is missing; installing...'; sudo apt-get update; sudo apt-get install -y live-build debootstrap xorriso squashfs-tools mtools dosfstools syslinux syslinux-common isolinux grub-pc-bin grub-efi-amd64-bin grub-common curl ca-certificates python3; }; sudo env ARCH=$Arch bash build/build-iso.sh $argLine"

    Write-Host "running: bash build/build-iso.sh $argLine" -ForegroundColor DarkGray
    & wsl.exe @distroArgs -- bash -lc $inner
    $code = $LASTEXITCODE
    if ($code -ne 0) {
        Fail "WSL build failed with exit code $code. Check build/build.log inside the project."
    }
}

# ------------------------------------------------------------- Docker ------
function Invoke-DockerBuild {
    if (-not (Test-Command 'docker')) { return $false }
    try {
        & docker version --format '{{.Server.Version}}' *> $null
        if ($LASTEXITCODE -ne 0) { return $false }
    } catch {
        return $false
    }

    Write-Host 'backend: Docker' -ForegroundColor Green
    $image = 'opencell-builder'

    Write-Host "building container image ($image)..." -ForegroundColor DarkGray
    & docker build -t $image -f (Join-Path $Root 'build\Dockerfile') $Root
    if ($LASTEXITCODE -ne 0) { Fail 'docker build failed.' }

    $dist = Join-Path $Root 'dist'
    New-Item -ItemType Directory -Force -Path $dist | Out-Null

    $runArgs = @(
        'run', '--rm', '--privileged',
        '-e', "ARCH=$Arch",
        '-v', "${dist}:/src/dist",
        '-v', "${Root}:/src",
        $image,
        'bash', 'build/build-iso.sh'
    ) + $scriptArgs

    Write-Host "running: bash build/build-iso.sh $argLine" -ForegroundColor DarkGray
    & docker @runArgs
    if ($LASTEXITCODE -ne 0) { Fail 'Docker build failed.' }
    return $true
}

# --------------------------------------------------------------- main ------
if ($Docker) {
    if (-not (Invoke-DockerBuild)) {
        Fail 'Docker is not available. Install Docker Desktop and start it, or run without -Docker.'
    }
} else {
    $distros = @(Get-WslDistros)
    if ($distros.Count -gt 0) {
        $chosen = $Distro
        if (-not $chosen) {
            $preferred = $distros | Where-Object { $_ -match 'Debian|Ubuntu' } | Select-Object -First 1
            $chosen = if ($preferred) { $preferred } else { $distros[0] }
        }
        Invoke-WslBuild $chosen
    } elseif (Invoke-DockerBuild) {
        # built in Docker
    } else {
        Fail @'
No Linux backend found.

The ISO must be built with Debian live-build on Linux. Pick one:

  1. WSL (recommended, needs admin once):
       wsl --install -d Debian
     then reboot and run this script again.

  2. Docker Desktop:
     install it, start it, then run:
       build\build.ps1 -Docker

  3. GitHub Actions (no local Linux needed):
     push this folder to GitHub and run the "Build ISO" workflow.
     The finished ISO is uploaded as a workflow artifact.

Docs: build/README.md
'@
    }
}

$iso = Get-ChildItem (Join-Path $Root 'dist') -Filter '*.iso' -ErrorAction SilentlyContinue |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1

if ($iso) {
    Write-Host ''
    Write-Host '== done ==' -ForegroundColor Green
    Write-Host "ISO:  $($iso.FullName)"
    $sum = "$($iso.FullName).sha256"
    if (Test-Path $sum) { Write-Host "sum:  $sum" }
} else {
    Fail 'Build finished but dist\*.iso was not found.'
}
