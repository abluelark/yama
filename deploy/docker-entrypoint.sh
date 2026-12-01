#!/bin/sh
set -eu

: "${VITE_SUBSONIC_URL:?VITE_SUBSONIC_URL is required}"
: "${VITE_SUBSONIC_USER:?VITE_SUBSONIC_USER is required}"
: "${VITE_SUBSONIC_PASS:?VITE_SUBSONIC_PASS is required}"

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
