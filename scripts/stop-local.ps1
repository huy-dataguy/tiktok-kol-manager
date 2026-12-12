$ErrorActionPreference = "Continue"

$root = Split-Path -Parent $PSScriptRoot
$pgData = Join-Path $env:TEMP "kolapp-pgdata"
$pgCtl = Join-Path $root "node_modules\@embedded-postgres\windows-x64\native\bin\pg_ctl.exe"

Write-Host "Stopping Kolapp / dtk services ..."

$ports = 3000, 5173, 8000, 9000
foreach ($port in $ports) {
    Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
        Select-Object -ExpandProperty OwningProcess -Unique |
        ForEach-Object {
            Write-Host "  stop pid $_ (port $port)"
            Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue
        }
}

Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -match "dtk worker" } |
    ForEach-Object {
        Write-Host "  stop dtk worker pid $($_.ProcessId)"
        Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
    }

Get-NetTCPConnection -LocalPort 6379 -State Listen -ErrorAction SilentlyContinue |
    Select-Object -ExpandProperty OwningProcess -Unique |
    ForEach-Object {
        Write-Host "  stop redis pid $_"
        Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue
    }

& $pgCtl -D $pgData -m fast stop
Write-Host "Done."
