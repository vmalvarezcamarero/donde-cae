#!/usr/bin/env bash
# Prepara todo lo necesario para montar los Shorts (voz, tipografías y dependencias). ~350 MB la primera vez.
set -e
cd "$(dirname "$0")/.."
npm ci --silent
mkdir -p promo/.cache/fonts
python3 -c "import sherpa_onnx, soundfile, playwright, PIL, numpy" 2>/dev/null || pip install --break-system-packages -q sherpa-onnx soundfile playwright pillow numpy
command -v google-chrome chromium chromium-browser >/dev/null || python3 -m playwright install --with-deps chromium
(cd promo/.cache/fonts && [ -d node_modules ] || (npm init -y >/dev/null && npm i --silent @fontsource-variable/bricolage-grotesque @fontsource-variable/figtree @fontsource/ibm-plex-mono @fontsource/saira-stencil-one))
if [ ! -f promo/.cache/kokoro-multi-lang-v1_0/model.onnx ]; then
  curl -fsSL https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_0.tar.bz2 | tar xj -C promo/.cache
fi
CI=1 npx wrangler d1 execute physle --local --file migrations/0001_init.sql >/dev/null 2>&1 || true
echo "Listo. Ahora: npx wrangler dev --port 8787  y  python3 promo/render.py still 1"
