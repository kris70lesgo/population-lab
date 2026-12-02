#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

if ! command -v uv >/dev/null 2>&1; then
  echo "uv is required. Install it from https://docs.astral.sh/uv/ and try again." >&2
  exit 1
fi
if [ ! -d node_modules ]; then
  npm install
fi

if [ -z "${AGENT_SHARED_SECRET:-}" ]; then
  AGENT_SHARED_SECRET="$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"
  export AGENT_SHARED_SECRET
fi
WEB_PORT="${WEB_PORT:-3001}"

cd "$ROOT_DIR/backend"
uv sync

PIDS=()
cleanup() {
  for pid in "${PIDS[@]:-}"; do
    kill "$pid" 2>/dev/null || true
  done
  wait 2>/dev/null || true
}
trap cleanup EXIT INT TERM

start_agent() {
  local role="$1"
  local port="$2"
  if [ "$role" = "behavior_estimator" ]; then
    AGENT_ROLE="$role" "$ROOT_DIR/backend/.venv/bin/uvicorn" agent_service:app --host 127.0.0.1 --port "$port" &
  else
    env -u DEEPSEEK_API_KEY AGENT_ROLE="$role" "$ROOT_DIR/backend/.venv/bin/uvicorn" agent_service:app --host 127.0.0.1 --port "$port" &
  fi
  PIDS+=("$!")
}

start_agent privacy_guard 8101
start_agent behavior_estimator 8102
start_agent population_builder 8103
start_agent consumer_panel 8104
start_agent insights_analyst 8105

wait_for_agent() {
  local name="$1"
  local port="$2"
  for attempt in $(seq 1 60); do
    if curl --silent --fail "http://127.0.0.1:${port}/health" >/dev/null; then
      return 0
    fi
    sleep 0.5
  done
  echo "Agent ${name} did not become ready on port ${port}." >&2
  exit 1
}

wait_for_agent privacy_guard 8101
wait_for_agent behavior_estimator 8102
wait_for_agent population_builder 8103
wait_for_agent consumer_panel 8104
wait_for_agent insights_analyst 8105

env -u DEEPSEEK_API_KEY "$ROOT_DIR/backend/.venv/bin/uvicorn" main:app --host 127.0.0.1 --port 8000 &
PIDS+=("$!")

cd "$ROOT_DIR"
env -u AGENT_SHARED_SECRET -u DEEPSEEK_API_KEY "$ROOT_DIR/node_modules/.bin/next" dev --hostname 127.0.0.1 --port "$WEB_PORT"
