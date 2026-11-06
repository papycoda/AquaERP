$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$python = Join-Path $root '.venv\Scripts\python.exe'
$backendOut = Join-Path $root 'tmp-live-backend.out.log'
$backendErr = Join-Path $root 'tmp-live-backend.err.log'
$frontendOut = Join-Path $root 'tmp-live-frontend.out.log'
$frontendErr = Join-Path $root 'tmp-live-frontend.err.log'
$browserOut = Join-Path $root 'tmp-live-browser.out.log'
$browserErr = Join-Path $root 'tmp-live-browser.err.log'
$frontendIndex = Join-Path $root 'frontend\dist\index.html'
$edgePath = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'

function Wait-HttpReady {
    param(
        [Parameter(Mandatory = $true)][string]$Url,
        [int]$TimeoutSeconds = 120
    )

    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        try {
            $response = Invoke-WebRequest -UseBasicParsing -Uri $Url -Method GET
            if ($response.StatusCode -ge 200 -and $response.StatusCode -lt 500) {
                return
            }
        } catch {
            $message = $_.Exception.Message
            if ($message -match '\(405\)' -or $message -match '\(400\)' -or $message -match '\(401\)' -or $message -match '\(403\)') {
                return
            }
        }
        Start-Sleep -Seconds 1
    }

    throw "Timed out waiting for $Url"
}

function Show-LogTail {
    param([string]$Path, [string]$Label)

    if (Test-Path $Path) {
        Write-Host "`n[$Label]"
        Get-Content $Path -Tail 40
    }
}

function Assert-PortFree {
    param([int]$Port)

    $matches = netstat -ano | Select-String -Pattern "[:\]]$Port\s+.*LISTENING\s+(\d+)"
    if ($matches) {
        $pid = $matches[0].Matches[0].Groups[1].Value
        throw "Port $Port is already in use by PID $pid. Stop the existing process before running live E2E."
    }
}

Push-Location $root
try {
    if ([string]::IsNullOrWhiteSpace($env:AQUAERP_DEMO_PASSWORD) -or $env:AQUAERP_DEMO_PASSWORD.Length -lt 16) {
        throw 'Set AQUAERP_DEMO_PASSWORD to a unique value of at least 16 characters before running live E2E.'
    }

    $env:USE_SQLITE = 'True'
    $env:VITE_ENABLE_PERFORMANCE_MOCKS = 'false'

    & $python manage.py migrate
    & $python manage.py seed_demo_e2e

    if (!(Test-Path $frontendIndex)) {
        throw "frontend/dist/index.html was not found. Run 'npm.cmd --prefix frontend run build' before test:e2e:live."
    }
    if (!(Test-Path $edgePath)) {
        throw "Microsoft Edge was not found at $edgePath."
    }

    Assert-PortFree -Port 8000
    Assert-PortFree -Port 3000
    Assert-PortFree -Port 9222

    if (Test-Path $backendOut) { Remove-Item $backendOut -Force }
    if (Test-Path $backendErr) { Remove-Item $backendErr -Force }
    if (Test-Path $frontendOut) { Remove-Item $frontendOut -Force }
    if (Test-Path $frontendErr) { Remove-Item $frontendErr -Force }
    if (Test-Path $browserOut) { Remove-Item $browserOut -Force }
    if (Test-Path $browserErr) { Remove-Item $browserErr -Force }

    $backend = Start-Process -FilePath $python `
        -ArgumentList '-u', 'manage.py', 'runserver', '127.0.0.1:8000', '--noreload' `
        -WorkingDirectory $root `
        -PassThru `
        -RedirectStandardOutput $backendOut `
        -RedirectStandardError $backendErr

    $frontend = Start-Process -FilePath $python `
        -ArgumentList '-u', 'scripts\serve_spa.py', 'frontend\dist', '--host', '127.0.0.1', '--port', '3000' `
        -WorkingDirectory $root `
        -PassThru `
        -RedirectStandardOutput $frontendOut `
        -RedirectStandardError $frontendErr

    Wait-HttpReady -Url 'http://127.0.0.1:8000/api/auth/login/'
    Wait-HttpReady -Url 'http://127.0.0.1:3000/'

    $browserUserDataDir = Join-Path $env:TEMP 'aquaerp-live-edge-profile'
    if (Test-Path $browserUserDataDir) {
        Remove-Item -LiteralPath $browserUserDataDir -Recurse -Force
    }
    New-Item -ItemType Directory -Path $browserUserDataDir | Out-Null

    $browser = Start-Process -FilePath $edgePath `
        -ArgumentList '--remote-debugging-port=9222', "--user-data-dir=$browserUserDataDir", 'about:blank' `
        -WorkingDirectory $root `
        -PassThru `
        -RedirectStandardOutput $browserOut `
        -RedirectStandardError $browserErr

    Wait-HttpReady -Url 'http://127.0.0.1:9222/json/version/'

    $env:E2E_BASE_URL = 'http://127.0.0.1:3000'
    $env:E2E_CDP_URL = 'http://127.0.0.1:9222'

    node frontend\e2e-live\live-performance-runner.mjs
    if ($LASTEXITCODE -ne 0) {
        throw "Live browser verification returned exit code $LASTEXITCODE"
    }
} catch {
    Show-LogTail -Path $backendOut -Label 'Backend stdout tail'
    Show-LogTail -Path $backendErr -Label 'Backend stderr tail'
    Show-LogTail -Path $frontendOut -Label 'Frontend stdout tail'
    Show-LogTail -Path $frontendErr -Label 'Frontend stderr tail'
    Show-LogTail -Path $browserOut -Label 'Browser stdout tail'
    Show-LogTail -Path $browserErr -Label 'Browser stderr tail'
    throw
} finally {
    if ($backend -and !$backend.HasExited) {
        Stop-Process -Id $backend.Id -Force
    }
    if ($frontend -and !$frontend.HasExited) {
        Stop-Process -Id $frontend.Id -Force
    }
    if ($browser -and !$browser.HasExited) {
        Stop-Process -Id $browser.Id -Force
    }
    Pop-Location
}
