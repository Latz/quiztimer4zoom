#!/usr/bin/env bash
# Starts `vercel dev` on port 3000 and the Cloudflare tunnel (localdev.fuzzy.monster)
# that forwards to it. Ctrl+C stops both.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
PORT=3000

for cmd in vercel cloudflared; do
	command -v "$cmd" >/dev/null || { echo "$cmd not found in PATH" >&2; exit 1; }
done

if ss -ltn "sport = :$PORT" 2>/dev/null | grep -q LISTEN; then
	echo "Port $PORT is already in use; stop the other server first." >&2
	exit 1
fi

cleanup() {
	trap - INT TERM EXIT
	echo "Stopping vercel dev and cloudflared..."
	kill $(jobs -p) 2>/dev/null || true
	wait 2>/dev/null || true
}
trap cleanup INT TERM EXIT

cd "$PROJECT_ROOT"
# The tunnel (~/.cloudflared/config.yml) forwards to this machine's LAN IP, so listen on all interfaces
vercel dev --listen "0.0.0.0:$PORT" 2>&1 | sed -u 's/^/[vercel] /' &
cloudflared tunnel run 2>&1 | sed -u 's/^/[tunnel] /' &

# Exit (and stop the other) as soon as either one dies
wait -n
