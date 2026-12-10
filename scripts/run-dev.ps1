# Development helper for Windows: serve the shell with the host daemon.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$port = if ($env:PORT) { $env:PORT } else { "8642" }
$url = "http://127.0.0.1:$port/"

Write-Host "OpenCell-OS shell: $url"
Start-Job -ScriptBlock {
    Start-Sleep -Seconds 1
    Start-Process $using:url
} | Out-Null

python host/opencelld.py --shell shell --port $port
