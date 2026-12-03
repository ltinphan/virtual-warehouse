#!/usr/bin/env bash
# ==============================================================================
# macOS / Linux End-to-End 3D Pipeline: CAD (.STEP) -> Blender (.blend) -> Web (.glb)
# ==============================================================================
# Usage on MacBook Pro:
#   npm run pipeline:3d
#
# Automatically locates Blender on macOS (/Applications/Blender.app) or PATH,
# optionally regenerates parametric .STEP CAD parts if `build123d` is installed,
# rebuilds/exports the modular .glb kit + `src/sim/generated-layout.json`, and
# compresses meshes with Meshopt for 60-120 FPS WebGL rendering.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if python3 -c "import build123d" >/dev/null 2>&1; then
  echo "==> [1/3] Regenerating ISO 10303-21 .STEP CAD parts (cad/exports/*.step)..."
  python3 cad/generate_cad_step.py
else
  echo "==> [1/3] Keeping existing CAD .STEP assemblies in cad/exports/ (install 'pip install build123d' to regenerate parametric CAD)."
fi

BLENDER_BIN=""
if command -v blender >/dev/null 2>&1; then
  BLENDER_BIN="$(command -v blender)"
elif [ -x "/Applications/Blender.app/Contents/MacOS/Blender" ]; then
  BLENDER_BIN="/Applications/Blender.app/Contents/MacOS/Blender"
elif [ -x "$HOME/Applications/Blender.app/Contents/MacOS/Blender" ]; then
  BLENDER_BIN="$HOME/Applications/Blender.app/Contents/MacOS/Blender"
else
  echo "ERROR: Blender not found. Install Blender 4.x from https://www.blender.org/download/ (macOS: /Applications/Blender.app)." >&2
  exit 1
fi

echo "==> [2/3] Running Blender Studio ($BLENDER_BIN) -> blender/virtual_warehouse_master.blend + public/models/kit/*.glb + src/sim/generated-layout.json..."
"$BLENDER_BIN" --background --python-exit-code 1 --python tools/blender_build_twin.py

echo "==> [3/3] Optimizing .glb packages with glTF-Transform + Meshopt..."
node tools/optimize_glb.mjs

echo "==> Done! Run 'npm run dev' to launch the Web Simulator."
