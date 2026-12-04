#!/usr/bin/env bash
# ==============================================================================
# macOS / Linux End-to-End 3D Pipeline: CAD (.STEP) -> Blender (.blend) -> Web (.glb)
# ==============================================================================
# Usage on MacBook Pro:
#   npm run pipeline:3d        # Non-destructive sync: exports edited .blend + SIM_MARKERS -> .glb + JSON
#   npm run pipeline:rebuild   # Full parametric rebuild: regenerates .STEP + master .blend from Python
#
# By default (`npm run pipeline:3d`), if `blender/virtual_warehouse_master.blend`
# already exists, it opens that master `.blend` WITHOUT overwriting it so any
# mesh, material, rig, camera, or marker edits you saved in Blender flow directly
# into `public/models/kit/*.glb` and `src/sim/generated-layout.json`.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

REBUILD=0
if [[ "${1:-}" == "--rebuild" ]] || [[ ! -f "blender/virtual_warehouse_master.blend" ]]; then
  REBUILD=1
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

if [[ "$REBUILD" -eq 1 ]]; then
  if python3 -c "import build123d" >/dev/null 2>&1; then
    echo "==> [1/3] Regenerating ISO 10303-21 .STEP CAD parts (cad/exports/*.step)..."
    python3 cad/generate_cad_step.py
  else
    echo "WARNING: Python package 'build123d' is NOT installed — existing CAD .STEP files in cad/exports/ were NOT regenerated and may be out of date relative to script changes. Run 'pip install build123d' to regenerate .STEP assemblies." >&2
  fi
  echo "==> [2/3] Rebuilding parametric master scene (blender/virtual_warehouse_master.blend) + exporting .glb kits + generated-layout.json..."
  "$BLENDER_BIN" --background --python-exit-code 1 --python tools/blender_build_twin.py -- --force-overwrite
else
  echo "==> [1/2] Non-destructive sync from existing blender/virtual_warehouse_master.blend -> public/models/kit/*.glb + src/sim/generated-layout.json..."
  "$BLENDER_BIN" --background blender/virtual_warehouse_master.blend --python-exit-code 1 --python tools/blender_export_sync.py
fi

echo "==> Optimizing .glb packages with glTF-Transform + Meshopt..."
node tools/optimize_glb.mjs

echo "==> Done! Run 'npm run dev' to launch the Web Simulator."
