#Requires -Version 5.1
<#
    OpenCell-OS - one-shot, unattended ISO build for Windows.

    WSL is enabled on this machine but needs one reboot. This script wires
    everything up so that after the reboot nothing has to be clicked:

      * downloads the WSL2 kernel (only if it is missing),
      * imports a private Ubuntu 24.04 distro ("OpenCellBuild", ~600 MB),
      * installs live-build and the bootloader toolchain inside it,
      * copies this project into the distro,
      * builds dist/OpenCell-OS-amd64.iso (with RPCS3, falls back without),
      * copies the ISO, checksum and build log back to Windows,
      * removes its own scheduled task when finished.

    Usage:
      powershell -ExecutionPolicy Bypass -File build\post-reboot-build.ps1 -Register
      powershell -ExecutionPolicy Bypass -File build\post-reboot-build.ps1        # run now
      powershell -ExecutionPolicy Bypass -File build\post-reboot-build.ps1 -NoRpcs3

    Progress:
      build\post-reboot-build.log     full log
      build\post-reboot-build.status  last stage (also "done: <iso path>")
#>
param(
    [string]$Root = (Join-Path $env:USERPROFILE 'OpenCell-OS'),
    [switch]$Register,
    [switch]$Unregister,
    [switch]$NoRpcs3
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$TaskName   = 'OpenCellOS-Build'
$DistroName = 'OpenCellBuild'
$WslDir     = Join-Path $env:LOCALAPPDATA 'OpenCell\wsl'
$TarUrl     = 'https://cdimage.ubuntu.com/ubuntu-base/releases/24.04.3/release/ubuntu-base-24.04.3-base-amd64.tar.gz'
$KernelUrl  = 'https://wslstorestorage.blob.core.windows.net/wslblob/wsl_update_x64.msi'
$LogFile    = Join-Path $Root 'build\post-reboot-build.log'
$StatusFile = Join-Path $Root 'build\post-reboot-build.status'

function Test-Admin {
    $id = [Security.Principal.WindowsIdentity]::GetCurrent()
    (New-Object Security.Principal.WindowsPrincipal($id)).IsInRole(
        [Security.Principal.WindowsBuiltInRole]::Administrator)
}

$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Log([string]$Message) {
    $line = '{0}  {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Message
    Write-Host $line
    try {
        [System.IO.File]::AppendAllText($LogFile, $line + "`r`n", $Utf8NoBom)
    } catch {
        Write-Host ("log write failed: {0}" -f $_.Exception.Message) -ForegroundColor DarkYellow
    }
}

function Set-Status([string]$Text) {
    try {
        [System.IO.File]::WriteAllText($StatusFile, $Text + "`r`n", $Utf8NoBom)
    } catch {
        Write-Host ("status write failed: {0}" -f $_.Exception.Message) -ForegroundColor DarkYellow
    }
}

function Invoke-Native {
    param([string]$Exe, [string[]]$Arguments)
    Log ('$ ' + $Exe + ' ' + ($Arguments -join ' '))
    & $Exe @Arguments 2>&1 | ForEach-Object {
        $text = [string]$_
        if ($text -and $text.Trim()) {
            Log ('    ' + ($text -replace "`0", '').TrimEnd())
        }
    }
    return $LASTEXITCODE
}

function Invoke-Wsl {
    param([string[]]$Arguments)
    Invoke-Native 'wsl.exe' (@('-d', $DistroName, '-u', 'root', '--') + $Arguments)
}

function Download-File([string]$Url, [string]$Destination) {
    if ((Test-Path $Destination) -and ((Get-Item $Destination).Length -gt 1MB)) {
        Log ("cached: {0} ({1:N1} MB)" -f $Destination, ((Get-Item $Destination).Length / 1MB))
        return
    }
    Log ("downloading {0}" -f $Url)
    New-Item -ItemType Directory -Force -Path (Split-Path $Destination) | Out-Null
    $client = New-Object Net.WebClient
    $client.Headers.Add('User-Agent', 'OpenCell-OS-builder')
    $client.DownloadFile($Url, $Destination)
    Log ("saved: {0} ({1:N1} MB)" -f $Destination, ((Get-Item $Destination).Length / 1MB))
}

function Get-WslDistros {
    $raw = & wsl.exe -l -q 2>&1 | Out-String
    ($raw -replace "`0", '') -split "`r?`n" |
        ForEach-Object { $_.Trim() } |
        Where-Object { $_ -and $_.Length -lt 64 -and $_ -notmatch '\s' }
}

# ------------------------------------------------------------------ task ---
function Register-BuildTask {
    if (-not (Test-Admin)) {
        Log 'elevation required, asking for it'
        Start-Process -FilePath 'powershell.exe' -Verb RunAs -ArgumentList @(
            '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $PSCommandPath,
            '-Register', '-Root', $Root
        ) -Wait
        return
    }
    $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument (
        '-NoProfile -ExecutionPolicy Bypass -File "{0}" -Root "{1}"' -f $PSCommandPath, $Root)
    $trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
    $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries `
        -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew `
        -ExecutionTimeLimit ([TimeSpan]::FromHours(0))
    $principal = New-ScheduledTaskPrincipal -UserId ("{0}\{1}" -f $env:USERDOMAIN, $env:USERNAME) `
        -LogonType Interactive -RunLevel Highest
    Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger `
        -Settings $settings -Principal $principal -Force `
        -Description 'Builds the OpenCell-OS ISO automatically after the WSL reboot' | Out-Null
    Log ("scheduled task '{0}' registered for {1}\{2} at logon" -f $TaskName, $env:USERDOMAIN, $env:USERNAME)
}

# ------------------------------------------------------------------ main ---
if ($Unregister) {
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
    Log 'scheduled task removed'
    exit 0
}

if ($Register) {
    Register-BuildTask
    exit 0
}

if (-not (Test-Path $Root)) {
    throw "project folder not found: $Root"
}
if (-not (Test-Admin)) {
    Log 'build needs elevation, relaunching'
    Start-Process -FilePath 'powershell.exe' -Verb RunAs -ArgumentList @(
        '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $PSCommandPath, '-Root', $Root
    ) -Wait
    exit 0
}

Log '================ OpenCell-OS ISO build ================'
Set-Status 'starting'

# 1. network -----------------------------------------------------------
Set-Status 'waiting for network'
Log 'waiting for network'
$online = $false
for ($i = 1; $i -le 60; $i++) {
    try {
        $null = Invoke-WebRequest -Uri 'http://deb.debian.org/debian/dists/bookworm/Release' `
            -Method Head -UseBasicParsing -TimeoutSec 10
        $online = $true
        break
    } catch {
        Start-Sleep -Seconds 10
    }
}
if (-not $online) {
    Set-Status 'failed: no network'
    Log 'no network after 10 minutes, giving up'
    exit 1
}
Log 'network is up'

# 2. WSL2 --------------------------------------------------------------
Set-Status 'checking wsl'
$code = Invoke-Native 'wsl.exe' @('--set-default-version', '2')
if ($code -ne 0) {
    Log 'WSL2 is not usable yet, installing the kernel update'
    $msi = Join-Path $env:TEMP 'wsl_update_x64.msi'
    Download-File $KernelUrl $msi
    $p = Start-Process -FilePath 'msiexec.exe' -ArgumentList @('/i', $msi, '/qn', '/norestart') -Wait -PassThru
    Log ("kernel msi exit code: {0}" -f $p.ExitCode)
    $code = Invoke-Native 'wsl.exe' @('--set-default-version', '2')
}
if ($code -ne 0) {
    Set-Status 'failed: wsl2 unavailable (reboot done?)'
    Log 'WSL2 still unavailable. Reboot the PC (the Windows features are enabled but pending).'
    exit 1
}
Log 'WSL2 is available'

# 3. import build distro ----------------------------------------------
Set-Status 'preparing wsl distro'
if (-not ((Get-WslDistros) -contains $DistroName)) {
    $tar = Join-Path $WslDir 'ubuntu-base.tar.gz'
    Download-File $TarUrl $tar
    New-Item -ItemType Directory -Force -Path (Join-Path $WslDir $DistroName) | Out-Null
    $code = Invoke-Native 'wsl.exe' @('--import', $DistroName, (Join-Path $WslDir $DistroName), $tar, '--version', '2')
    if ($code -ne 0) {
        Set-Status 'failed: wsl import'
        Log 'import failed'
        exit 1
    }
}

# 4. toolchain ---------------------------------------------------------
Set-Status 'installing live-build toolchain'
$packages = @(
    'live-build', 'debootstrap', 'debian-archive-keyring', 'gnupg',
    'syslinux', 'syslinux-common', 'isolinux', 'xorriso', 'squashfs-tools',
    'mtools', 'dosfstools', 'grub-pc-bin', 'grub-efi-amd64-bin', 'grub-common',
    'curl', 'ca-certificates', 'python3', 'unzip', 'rsync', 'file',
    'xz-utils', 'zstd', 'bzip2', 'apt-utils'
) -join ' '
$prep = @(
    'set -e',
    'export DEBIAN_FRONTEND=noninteractive',
    'apt-get update',
    "apt-get install -y --no-install-recommends $packages",
    'mkdir -p /root',
    'echo ok'
) -join ' && '
$code = Invoke-Wsl @('bash', '-lc', $prep)
if ($code -ne 0) {
    Set-Status 'failed: toolchain install'
    Log 'toolchain installation failed'
    exit 1
}

# 5. project copy ------------------------------------------------------
Set-Status 'copying project'
$wslRoot = (& wsl.exe -d $DistroName -u root -- wslpath -a $Root 2>&1 | Out-String).Trim()
if (-not $wslRoot -or -not $wslRoot.StartsWith('/')) {
    Set-Status 'failed: wslpath'
    Log ("could not resolve the project path inside WSL: '{0}'" -f $wslRoot)
    exit 1
}
Log ("project path in WSL: {0}" -f $wslRoot)
$copy = "rm -rf /root/project && mkdir -p /root/project && rsync -a --exclude dist --exclude 'build/post-reboot-build.log' '" +
        $wslRoot + "/' /root/project/ && echo copied"
$code = Invoke-Wsl @('bash', '-lc', $copy)
if ($code -ne 0) {
    Set-Status 'failed: project copy'
    Log 'copy failed'
    exit 1
}

# 6. build -------------------------------------------------------------
$attempts = @()
if (-not $NoRpcs3) { $attempts += '--with-rpcs3' }
$attempts += ''

$built = $false
foreach ($extra in $attempts) {
    Set-Status ("building" + ($(if ($extra) { " ($extra)" } else { '' })))
    Log ("=== build attempt: build/build-iso.sh $extra ===")
    $cmd = 'cd /root/project && bash build/build-iso.sh ' + $extra
    $code = Invoke-Wsl @('bash', '-lc', $cmd)

    # keep the native log for inspection
    $null = Invoke-Wsl @('bash', '-lc',
        "cp -f /root/project/build/build.log '$wslRoot/build/build-wsl.log' 2>/dev/null || true")

    if ($code -eq 0) { $built = $true; break }
    Log ("attempt failed with exit code {0}" -f $code)
}

if (-not $built) {
    Set-Status 'failed: build'
    Log 'build failed, see build/build-wsl.log'
    $null = Invoke-Wsl @('bash', '-lc', "cp -f /root/project/build/build.log '$wslRoot/build/build-wsl.log' 2>/dev/null || true")
    exit 1
}

# 7. collect result ----------------------------------------------------
Set-Status 'copying iso back'
Log 'copying the ISO back to Windows'
$collect = "mkdir -p '$wslRoot/dist' && cp -f /root/project/dist/*.iso /root/project/dist/*.sha256 '$wslRoot/dist/' 2>/dev/null; " +
           "ls -lh /root/project/dist; echo collected"
$code = Invoke-Wsl @('bash', '-lc', $collect)
$iso = Get-ChildItem (Join-Path $Root 'dist') -Filter '*.iso' -ErrorAction SilentlyContinue |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not $iso) {
    Set-Status 'failed: iso missing'
    Log 'build succeeded but the ISO was not copied'
    exit 1
}

$wslIso = ('{0}/dist/{1}' -f $wslRoot, $iso.Name)
$check = Invoke-Native 'wsl.exe' @('-d', $DistroName, '-u', 'root', '--',
    'sha256sum', '-c', ('{0}.sha256' -f $wslIso).Replace('\', '/'))
if ($check -ne 0) { Log 'warning: checksum verification failed' }

Log ("ISO ready: {0} ({1:N1} MB)" -f $iso.FullName, ($iso.Length / 1MB))
Set-Status ("done: " + $iso.FullName)

# 8. cleanup -----------------------------------------------------------
$null = Invoke-Native 'wsl.exe' @('--terminate', $DistroName)
Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
Log 'finished, scheduled task removed'
exit 0
