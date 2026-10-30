@echo off
setlocal enabledelayedexpansion

set "SCRIPT_DIR=%~dp0"
set "BACKEND_DIR=%SCRIPT_DIR%Backend"
set "FRONTEND_DIR=%SCRIPT_DIR%SmartCalendar"
set "VENV_DIR=%BACKEND_DIR%\.venv"
set "VENV_PY=%VENV_DIR%\Scripts\python.exe"
set "TUNNEL_LOG=%TEMP%\localtunnel_%RANDOM%.log"

:: -t serves the backend and Expo through tunnels; without it the phone must be on the same network
set "USE_TUNNEL=0"
:parse_args
if "%~1"=="" goto args_done
if /i "%~1"=="-t" (
    set "USE_TUNNEL=1"
) else (
    echo Usage: %~nx0 [-t]
    echo   -t  expose the backend with localtunnel and start Expo with --tunnel
    exit /b 1
)
shift
goto parse_args
:args_done

:: 1. Setup Python virtual environment for Backend
if not exist "%VENV_PY%" (
    where python >nul 2>&1
    if errorlevel 1 (
        where py >nul 2>&1
        if errorlevel 1 (
            echo Error: Python 3 was not found in PATH. Please install Python.
            exit /b 1
        ) else (
            set "SYS_PY=py"
        )
    ) else (
        set "SYS_PY=python"
    )

    echo Virtual environment not found at %VENV_DIR%. Creating one...
    !SYS_PY! -m venv "%VENV_DIR%"
    if errorlevel 1 (
        echo Error: Failed to create virtual environment.
        exit /b 1
    )
)

:: Update venv dependencies before running backend
if exist "%BACKEND_DIR%\requirements.txt" (
    echo Updating backend dependencies from requirements.txt...
    "%VENV_PY%" -m pip install --upgrade pip
    "%VENV_PY%" -m pip install -r "%BACKEND_DIR%\requirements.txt"
)

:: 2. Start Backend in background
echo Starting Flask backend on port 5000...
start "SmartCalendar-Backend" /min cmd /c "cd /d "%BACKEND_DIR%" && "%VENV_PY%" app.py"

:: Wait briefly for Flask to initialize
timeout /t 2 /nobreak >nul

if "%USE_TUNNEL%"=="1" goto start_tunnel

:: 3. No tunnel: point the app at this machine's LAN address
set "LAN_IP="
for /f "usebackq delims=" %%i in (`powershell -NoProfile -Command "(Get-NetIPConfiguration | Where-Object IPv4DefaultGateway | Select-Object -First 1).IPv4Address.IPAddress"`) do set "LAN_IP=%%i"
if not defined LAN_IP set "LAN_IP=localhost"
set "API_URL=http://!LAN_IP!:5000"
set "EXPO_FLAGS="
goto set_env

:: 3. Start localtunnel in background
:start_tunnel
if exist "%TUNNEL_LOG%" del /f /q "%TUNNEL_LOG%" 2>nul
echo Starting localtunnel for port 5000...
start "SmartCalendar-Tunnel" /min cmd /c "npx --yes localtunnel --port 5000 > "%TUNNEL_LOG%" 2>&1"

echo Waiting for tunnel URL...
set "TUNNEL_URL="
for /L %%i in (1,1,60) do (
    if not defined TUNNEL_URL (
        timeout /t 1 /nobreak >nul
        if exist "%TUNNEL_LOG%" (
            for /f "tokens=4" %%u in ('findstr /i "your url is:" "%TUNNEL_LOG%" 2^>nul') do (
                set "TUNNEL_URL=%%u"
            )
            if not defined TUNNEL_URL (
                for /f "tokens=*" %%a in ('findstr /r "https://.*loca\.lt" "%TUNNEL_LOG%" 2^>nul') do (
                    for %%b in (%%a) do (
                        echo %%b | findstr "loca.lt" >nul && set "TUNNEL_URL=%%b"
                    )
                )
            )
        )
    )
)

if not defined TUNNEL_URL (
    echo Error: Failed to obtain localtunnel URL.
    if exist "%TUNNEL_LOG%" type "%TUNNEL_LOG%"
    goto cleanup
)

echo ==========================================
echo Tunnel ready: !TUNNEL_URL!
echo ==========================================
set "API_URL=!TUNNEL_URL!"
set "EXPO_FLAGS=--tunnel"

:: 4. Export EXPO_PUBLIC_API_URL and update .env.local
:set_env
set "EXPO_PUBLIC_API_URL=!API_URL!"

set "ENV_LOCAL=%FRONTEND_DIR%\.env.local"
if exist "%ENV_LOCAL%" (
    powershell -NoProfile -Command "(Get-Content '%ENV_LOCAL%') -replace '^EXPO_PUBLIC_API_URL=.*', 'EXPO_PUBLIC_API_URL=!API_URL!' | Set-Content '%ENV_LOCAL%'"
) else (
    echo EXPO_PUBLIC_API_URL=!API_URL!> "%ENV_LOCAL%"
)
echo Set EXPO_PUBLIC_API_URL to: !EXPO_PUBLIC_API_URL!

:: 5. Start Expo Frontend
echo Starting Expo frontend...
cd /d "%FRONTEND_DIR%"
call npx expo start --clear !EXPO_FLAGS!

:cleanup
echo.
echo Stopping background processes...
taskkill /F /FI "WINDOWTITLE eq SmartCalendar-Backend*" /T >nul 2>&1
taskkill /F /FI "WINDOWTITLE eq SmartCalendar-Tunnel*" /T >nul 2>&1
if exist "%TUNNEL_LOG%" del /f /q "%TUNNEL_LOG%" 2>nul
echo All services stopped.
