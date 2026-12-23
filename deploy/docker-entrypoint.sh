#!/bin/sh
set -eu

: "${VITE_SUBSONIC_URL:?VITE_SUBSONIC_URL is required}"

# Without an account here, everyone signs in with their own. With one, anyone who can open Yama can
# read it, so set it only on a network you trust.
VITE_SUBSONIC_USER=${VITE_SUBSONIC_USER:-}
VITE_SUBSONIC_PASS=${VITE_SUBSONIC_PASS:-}
if { [ -n "$VITE_SUBSONIC_USER" ] && [ -z "$VITE_SUBSONIC_PASS" ]; } ||
   { [ -z "$VITE_SUBSONIC_USER" ] && [ -n "$VITE_SUBSONIC_PASS" ]; }; then
    echo "Set both VITE_SUBSONIC_USER and VITE_SUBSONIC_PASS, or neither." >&2
    exit 1
fi

escape_js_string() {
    printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g'
}

escaped_user=$(escape_js_string "$VITE_SUBSONIC_USER")
escaped_pass=$(escape_js_string "$VITE_SUBSONIC_PASS")

cat > /usr/share/nginx/html/config.js <<EOF
window.__YAMA_CONFIG__ = Object.freeze({
  user: "${escaped_user}",
  pass: "${escaped_pass}"
});
EOF

exec /docker-entrypoint.sh nginx -g 'daemon off;'
