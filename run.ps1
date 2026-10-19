# Requires -Version 5.1
$ErrorActionPreference = "Stop"

$ScriptDir   = $PSScriptRoot
$BackendDir  = Join-Path $ScriptDir "Backend"
$FrontendDir = Join-Path $ScriptDir "SmartCalendar"
$VenvDir     = Join-Path $BackendDir ".venv"

$BackendProc = $null
$TunnelProc  = $null
$TunnelLog   = [System.IO.Path]::GetTempFileName()

function Cleanup {
    Write-Host "`nStopping background processes..."
    
    if ($TunnelProc -and !$TunnelProc.HasExited) {
        Write-Host "Stopping localtunnel..."
        Stop-Process -Id $TunnelProc.Id -Force -ErrorAction SilentlyContinue
    }
    
    if ($BackendProc -and !$BackendProc.HasExited) {
        Write-Host "Stopping Flask backend..."
        # On Windows, taskkill /T /F terminates the process tree including Werkzeug reloaders
        if ($IsWindows -or $env:OS -match "Windows") {
            Start-Process "taskkill" -ArgumentList "/PID $($BackendProc.Id) /T /F" -NoNewWindow -Wait -ErrorAction SilentlyContinue
        } else {
            Stop-Process -Id $BackendProc.Id -Force -ErrorAction SilentlyContinue
        }
    }

    if (Test-Path $TunnelLog) {
        Remove-Item -Path $TunnelLog -Force -ErrorAction SilentlyContinue
    }
    
    Write-Host "All services stopped."
}

try {
    # 1. Setup Python virtual environment for Backend
    $PythonBin = if (Test-Path (Join-Path $VenvDir "Scripts\python.exe")) {
        Join-Path $VenvDir "Scripts\python.exe"
    } elseif (Test-Path (Join-Path $VenvDir "bin\python3")) {
        Join-Path $VenvDir "bin\python3"
    } else {
        $null
    }

    if (-not $PythonBin) {
        $SysPython = if (Get-Command python -ErrorAction SilentlyContinue) {
            "python"
        } elseif (Get-Command py -ErrorAction SilentlyContinue) {
            "py"
        } else {
            Write-Error "Python 3 is required to create a virtual environment, but was not found."
            exit 1
        }

        Write-Host "Virtual environment not found at $VenvDir. Creating one..."
        & $SysPython -m venv $VenvDir

        $PythonBin = if (Test-Path (Join-Path $VenvDir "Scripts\python.exe")) {
            Join-Path $VenvDir "Scripts\python.exe"
        } else {
            Join-Path $VenvDir "bin\python3"
        }

        $PipBin = if (Test-Path (Join-Path $VenvDir "Scripts\pip.exe")) {
            Join-Path $VenvDir "Scripts\pip.exe"
        } else {
            Join-Path $VenvDir "bin\pip"
        }

        $ReqFile = Join-Path $BackendDir "requirements.txt"
        if (Test-Path $ReqFile) {
            Write-Host "Installing backend dependencies from requirements.txt..."
            & $PipBin install --upgrade pip
            & $PipBin install -r $ReqFile
        }
    }

    # 2. Start Backend
    Write-Host "Starting Flask backend on port 5000..."
    $BackendProc = Start-Process -FilePath $PythonBin -ArgumentList "app.py" -WorkingDirectory $BackendDir -PassThru -NoNewWindow

    # Wait briefly for Flask to initialize
    Start-Sleep -Seconds 2

    # 3. Start localtunnel
    Write-Host "Starting localtunnel for port 5000..."
    if ($IsWindows -or $env:OS -match "Windows") {
        $TunnelProc = Start-Process -FilePath "cmd.exe" -ArgumentList "/c npx localtunnel --port 5000 > `"$TunnelLog`" 2>&1" -PassThru -WindowStyle Hidden
    } else {
        $TunnelProc = Start-Process -FilePath "npx" -ArgumentList "localtunnel --port 5000" -RedirectStandardOutput $TunnelLog -RedirectStandardError $TunnelLog -PassThru
    }

    Write-Host "Waiting for tunnel URL..."
    $TunnelUrl = $null
    for ($i = 0; $i -lt 25; $i++) {
        if ($TunnelProc.HasExited) {
            Write-Error "localtunnel process terminated unexpectedly."
            if (Test-Path $TunnelLog) { Get-Content $TunnelLog }
            exit 1
        }

        Start-Sleep -Seconds 1
        if (Test-Path $TunnelLog) {
            $logContent = Get-Content -Path $TunnelLog -Raw -ErrorAction SilentlyContinue
            if ($logContent -match 'https://[^\s]*loca\.lt') {
                $TunnelUrl = $matches[0]
                break
            }
        }
    }

    if (-not $TunnelUrl) {
        Write-Error "Failed to obtain localtunnel URL."
        if (Test-Path $TunnelLog) { Get-Content $TunnelLog }
        exit 1
    }

    Write-Host "=========================================="
    Write-Host "Tunnel ready: $TunnelUrl"
    Write-Host "=========================================="

    # 4. Export EXPO_PUBLIC_API_URL and update .env.local
    $env:EXPO_PUBLIC_API_URL = $TunnelUrl

    $EnvLocal = Join-Path $FrontendDir ".env.local"
    if (Test-Path $EnvLocal) {
        $lines = Get-Content $EnvLocal
        if ($lines -match "^EXPO_PUBLIC_API_URL=") {
            $lines = $lines -replace "^EXPO_PUBLIC_API_URL=.*", "EXPO_PUBLIC_API_URL=$TunnelUrl"
            $lines | Set-Content $EnvLocal
        } else {
            Add-Content -Path $EnvLocal -Value "EXPO_PUBLIC_API_URL=$TunnelUrl"
        }
    } else {
        Set-Content -Path $EnvLocal -Value "EXPO_PUBLIC_API_URL=$TunnelUrl"
    }
    Write-Host "Set EXPO_PUBLIC_API_URL to: $env:EXPO_PUBLIC_API_URL"

    # 5. Start Frontend
    Write-Host "Starting Expo frontend..."
    Push-Location $FrontendDir
    try {
        npx expo start --tunnel
    } finally {
        Pop-Location
    }
}
finally {
    Cleanup
}
