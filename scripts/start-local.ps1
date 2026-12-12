$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$pgData = Join-Path $env:TEMP "kolapp-pgdata"
$pgLog = Join-Path $env:TEMP "kolapp-pg.log"
$pgCtl = Join-Path $root "node_modules\@embedded-postgres\windows-x64\native\bin\pg_ctl.exe"
$redisDir = Join-Path $root "dtk\.runtime\redis"

function Test-Port {
    param([int]$Port, [string]$HostName = "localhost")
    try {
        $client = New-Object System.Net.Sockets.TcpClient
        $client.Connect($HostName, $Port)
        $client.Close()
        return $true
    } catch {
        return $false
    }
}

function Wait-Port {
    param([int]$Port, [string]$Name, [int]$TimeoutSeconds = 60)
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        if (Test-Port -Port $Port) {
            Write-Host "OK  $Name (port $Port)"
            return
        }
        Start-Sleep -Seconds 1
    }
    Write-Host "WARN $Name chua san sang tren port $Port"
}

Write-Host "== KOL Intel local stack =="

if (-not (Test-Path (Join-Path $pgData "PG_VERSION"))) {
    Write-Host "Khoi tao PostgreSQL cluster tai $pgData ..."
    & $pgCtl initdb -D $pgData -U postgres --encoding=UTF8 --locale=C --auth=trust
    & $pgCtl -D $pgData -l $pgLog -o "-p 55432" start
} else {
    & $pgCtl -D $pgData status *> $null
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Starting PostgreSQL ..."
        & $pgCtl -D $pgData -l $pgLog -o "-p 55432" start
    }
}
Wait-Port -Port 55432 -Name "PostgreSQL"

Write-Host "Ensuring databases + migrations ..."
node (Join-Path $root "scripts\ensure-databases.mjs")
Push-Location $root
npm run migrate
npm run seed
Pop-Location
Push-Location (Join-Path $root "dtk")
$env:PATH = "$env:USERPROFILE\.local\bin;$env:PATH"
uv run --env-file .env alembic upgrade head
Pop-Location

$redisConf = Join-Path $redisDir "redis-test.conf"
if (-not (Test-Path $redisConf)) {
    @"
port 6379
bind 127.0.0.1
save ""
appendonly no
dir .
"@ | Set-Content -Path $redisConf -Encoding ASCII
}
if (-not (Test-Port -Port 6379)) {
    Write-Host "Starting Redis ..."
    Start-Process -FilePath (Join-Path $redisDir "redis-server.exe") `
        -ArgumentList "redis-test.conf" `
        -WorkingDirectory $redisDir `
        -WindowStyle Hidden
}
Wait-Port -Port 6379 -Name "Redis"

if (-not (Test-Port -Port 9000)) {
    Write-Host "Starting browser-rpc ..."
    Start-Process -FilePath (Join-Path $root "dtk\run-browser.cmd") -WindowStyle Hidden
}
Wait-Port -Port 9000 -Name "browser-rpc" -TimeoutSeconds 30

if (-not (Test-Port -Port 8000)) {
    Write-Host "Starting dtk API ..."
    Start-Process -FilePath (Join-Path $root "dtk\run-serve.cmd") -WindowStyle Hidden
}
Wait-Port -Port 8000 -Name "dtk API"

$worker = Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match "dtk worker" }
if (-not $worker) {
    Write-Host "Starting dtk worker ..."
    Start-Process -FilePath (Join-Path $root "dtk\run-worker.cmd") -WindowStyle Hidden
}

if (-not (Test-Port -Port 3000)) {
    Write-Host "Starting Kolapp API ..."
    Start-Process -FilePath (Join-Path $root "run-app-api.cmd") -WindowStyle Hidden
}
Wait-Port -Port 3000 -Name "Kolapp API"

if (-not (Test-Port -Port 5173)) {
    Write-Host "Starting Kolapp web ..."
    Start-Process -FilePath (Join-Path $root "run-app-web.cmd") -WindowStyle Hidden
}
Wait-Port -Port 5173 -Name "Kolapp web" -TimeoutSeconds 30

Write-Host ""
Write-Host "dtk console : http://127.0.0.1:8000  (admin / admin12345)"
Write-Host "Kolapp      : http://localhost:5173  (admin@local.test / admin12345)"
Start-Process "http://localhost:5173"
