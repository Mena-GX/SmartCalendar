#!/usr/bin/env bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$SCRIPT_DIR/Backend"
FRONTEND_DIR="$SCRIPT_DIR/SmartCalendar"

# -t serves the backend and Expo through tunnels; without it the phone must be on the same network
USE_TUNNEL=false
while getopts "t" opt; do
    case "$opt" in
        t) USE_TUNNEL=true ;;
        *)
            echo "Usage: $0 [-t]" >&2
            echo "  -t  expose the backend with localtunnel and start Expo with --tunnel" >&2
            exit 1
            ;;
    esac
done

BACKEND_PID=""
TUNNEL_PID=""
TUNNEL_LOG=""

cleanup() {
    echo ""
    echo "Stopping background processes..."
    if [ -n "$TUNNEL_PID" ] && kill -0 "$TUNNEL_PID" 2>/dev/null; then
        echo "Killing localtunnel (PID $TUNNEL_PID)..."
        kill "$TUNNEL_PID" 2>/dev/null || true
    fi
    if [ -n "$BACKEND_PID" ] && kill -0 "$BACKEND_PID" 2>/dev/null; then
        echo "Killing Flask backend (PID $BACKEND_PID)..."
        # Terminate any child processes (such as Flask reloader)
        pkill -P "$BACKEND_PID" 2>/dev/null || true
        kill "$BACKEND_PID" 2>/dev/null || true
    fi
    if [ -n "$TUNNEL_LOG" ] && [ -f "$TUNNEL_LOG" ]; then
        rm -f "$TUNNEL_LOG"
    fi
    echo "All services stopped."
}

# Trap exit signals to ensure cleanup
trap cleanup EXIT INT TERM

# 1. Setup Python virtual environment for Backend
VENV_DIR="$BACKEND_DIR/.venv"
if [ ! -f "$VENV_DIR/bin/python3" ]; then
    if ! command -v python3 &>/dev/null; then
        echo "Error: python3 is required to create a virtual environment, but was not found." >&2
        exit 1
    fi
    echo "Virtual environment not found at $VENV_DIR. Creating one..."
    python3 -m venv "$VENV_DIR"
fi

# Ensure backend dependencies are up to date before starting
if [ -f "$BACKEND_DIR/requirements.txt" ]; then
    echo "Updating backend dependencies from requirements.txt..."
    "$VENV_DIR/bin/pip" install --upgrade pip
    "$VENV_DIR/bin/pip" install -r "$BACKEND_DIR/requirements.txt"
fi

PYTHON_BIN="$VENV_DIR/bin/python3"

# 2. Start Backend
echo "Starting Flask backend on port 5000..."
(cd "$BACKEND_DIR" && "$PYTHON_BIN" app.py) &
BACKEND_PID=$!

# Wait briefly for Flask to initialize
sleep 2

if [ "$USE_TUNNEL" = true ]; then
    # 3. Start localtunnel
    TUNNEL_LOG=$(mktemp)
    echo "Starting localtunnel for port 5000..."
    npx --yes localtunnel --port 5000 > "$TUNNEL_LOG" 2>&1 &
    TUNNEL_PID=$!

    echo "Waiting for tunnel URL..."
    TUNNEL_URL=""
    for i in {1..60}; do
        if ! kill -0 "$TUNNEL_PID" 2>/dev/null; then
            echo "Error: localtunnel process terminated unexpectedly." >&2
            cat "$TUNNEL_LOG" >&2
            exit 1
        fi
        TUNNEL_URL=$(grep -o 'https://[^ ]*loca\.lt' "$TUNNEL_LOG" | head -n 1 || true)
        if [ -n "$TUNNEL_URL" ]; then
            break
        fi
        sleep 1
    done

    if [ -z "$TUNNEL_URL" ]; then
        echo "Error: Failed to obtain localtunnel URL." >&2
        cat "$TUNNEL_LOG" >&2
        exit 1
    fi

    echo "=========================================="
    echo "Tunnel ready: $TUNNEL_URL"
    echo "=========================================="
    API_URL="$TUNNEL_URL"
    EXPO_FLAGS=(--tunnel)
else
    # 3. No tunnel: point the app at this machine's LAN address
    case "$(uname)" in
        Darwin) LAN_IP=$(ipconfig getifaddr en0 || ipconfig getifaddr en1 || true) ;;
        *) LAN_IP=$(hostname -I 2>/dev/null | awk '{print $1}' || true) ;;
    esac
    API_URL="http://${LAN_IP:-localhost}:5000"
    EXPO_FLAGS=()
fi

# 4. Export EXPO_PUBLIC_API_URL and update .env.local
export EXPO_PUBLIC_API_URL="$API_URL"

ENV_LOCAL="$FRONTEND_DIR/.env.local"
if [ -f "$ENV_LOCAL" ]; then
    if grep -q "^EXPO_PUBLIC_API_URL=" "$ENV_LOCAL"; then
        sed -i.bak "s|^EXPO_PUBLIC_API_URL=.*|EXPO_PUBLIC_API_URL=$API_URL|" "$ENV_LOCAL" && rm -f "$ENV_LOCAL.bak"
    else
        echo "EXPO_PUBLIC_API_URL=$API_URL" >> "$ENV_LOCAL"
    fi
else
    echo "EXPO_PUBLIC_API_URL=$API_URL" > "$ENV_LOCAL"
fi
echo "Set EXPO_PUBLIC_API_URL to: $EXPO_PUBLIC_API_URL"

# 5. Start Frontend
echo "Starting Expo frontend..."
cd "$FRONTEND_DIR"
npx expo start --clear "${EXPO_FLAGS[@]}"
