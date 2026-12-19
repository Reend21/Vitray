#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WAYFIRE_CFG="${ROOT_DIR}/compositor/wayfire.ini"
SHELL_ENTRY="${ROOT_DIR}/shell/app.ts"
BUILD_DIR="${ROOT_DIR}/build"
RUNTIME_DIR="${XDG_RUNTIME_DIR:-/tmp/metro-runtime}"
mkdir -p "${RUNTIME_DIR}"

cleanup() {
  local exit_code=$?
  echo "[metro-dev] Tearing down nested session..."
  if [[ -n "${BRIDGE_PID:-}" ]] && kill -0 "${BRIDGE_PID}" 2>/dev/null; then
    kill "${BRIDGE_PID}" 2>/dev/null || true
  fi
  if [[ -n "${AGS_PID:-}" ]] && kill -0 "${AGS_PID}" 2>/dev/null; then
    kill "${AGS_PID}" 2>/dev/null || true
  fi
  if [[ -n "${WF_PID:-}" ]] && kill -0 "${WF_PID}" 2>/dev/null; then
    kill "${WF_PID}" 2>/dev/null || true
  fi
  exit "${exit_code}"
}
trap cleanup EXIT INT TERM

for cmd in wayfire ags; do
  if ! command -v "${cmd}" >/dev/null 2>&1; then
    echo "[metro-dev] Error: '${cmd}' is required in PATH." >&2
    exit 1
  fi
done

# Optional: build C++ components if meson & ninja are available
if command -v meson >/dev/null 2>&1 && command -v ninja >/dev/null 2>&1; then
  if [[ ! -d "${BUILD_DIR}" ]]; then
    meson setup "${BUILD_DIR}" "${ROOT_DIR}" || true
  fi
  if [[ -d "${BUILD_DIR}" ]]; then
    ninja -C "${BUILD_DIR}" || true
  fi
fi

# Start native metro-bridge DBus daemon if compiled
if [[ -x "${BUILD_DIR}/daemon/metro-bridge" ]]; then
  echo "[metro-dev] Starting metro-bridge DBus daemon..."
  "${BUILD_DIR}/daemon/metro-bridge" &
  BRIDGE_PID=$!
fi

# Launch nested Wayfire compositor on a single backend (avoid spawning both WL-1 and X11-1)
if [[ -z "${WLR_BACKENDS:-}" ]]; then
  if [[ -n "${WAYLAND_DISPLAY:-}" ]]; then
    export WLR_BACKENDS="wayland"
  else
    export WLR_BACKENDS="x11"
  fi
fi
export XCURSOR_SIZE=24
export QT_QPA_PLATFORM=wayland
export GDK_BACKEND=wayland
if [[ -d "${BUILD_DIR}/compositor/plugins" ]]; then
  export WAYFIRE_PLUGIN_PATH="${BUILD_DIR}/compositor/plugins${WAYFIRE_PLUGIN_PATH:+:${WAYFIRE_PLUGIN_PATH}}"
fi

echo "[metro-dev] Launching nested Wayfire with ${WAYFIRE_CFG}..."
wayfire -c "${WAYFIRE_CFG}" &
WF_PID=$!

# Wait for the new Wayland socket to appear
sleep 1.2
NEW_DISPLAY=$(ls -t "${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"/wayland-* 2>/dev/null | grep -v '\.lock$' | head -n1 || true)
if [[ -n "${NEW_DISPLAY}" ]]; then
  export WAYLAND_DISPLAY="$(basename "${NEW_DISPLAY}")"
  echo "[metro-dev] Attached to WAYLAND_DISPLAY=${WAYLAND_DISPLAY}"
fi

echo "[metro-dev] Launching AGS v2 shell (${SHELL_ENTRY})..."
if [[ -d "${ROOT_DIR}/shell/node_modules/.bin" ]]; then
  export PATH="${ROOT_DIR}/shell/node_modules/.bin:${PATH}"
fi
ags run "${SHELL_ENTRY}" --gtk 4 &
AGS_PID=$!

wait "${WF_PID}"
