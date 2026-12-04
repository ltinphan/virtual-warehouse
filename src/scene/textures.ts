/**
 * Procedural canvas textures — all original, generated at runtime, no
 * external assets. Deterministic (seeded PRNG) so every load looks the same.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Small deterministic PRNG so the concrete speckle is stable across runs. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function toTexture(c: HTMLCanvasElement, repeat?: [number, number]): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  return tex;
}

/**
 * Concrete floor: warm grey base, fine speckle, a few darker stains and
 * tyre scuffs, expansion joints on a grid. One tile covers ~12.5 m.
 */
export function makeFloorTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(1024, 1024);
  const rnd = mulberry32(20261203);
  g.fillStyle = '#8d9296';
  g.fillRect(0, 0, 1024, 1024);

  // Large soft tonal patches (uneven pour / wear).
  for (let i = 0; i < 40; i++) {
    const x = rnd() * 1024;
    const y = rnd() * 1024;
    const r = 80 + rnd() * 220;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    const light = rnd() > 0.5;
    grad.addColorStop(0, light ? 'rgba(255,255,255,0.05)' : 'rgba(40,44,48,0.06)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Fine speckle.
  for (let i = 0; i < 26000; i++) {
    const v = rnd();
    g.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(30,32,34,0.07)';
    g.fillRect(rnd() * 1024, rnd() * 1024, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  // Dark stains (oil / water marks).
  for (let i = 0; i < 14; i++) {
    const x = rnd() * 1024;
    const y = rnd() * 1024;
    const r = 18 + rnd() * 70;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(38,40,42,0.16)');
    grad.addColorStop(0.7, 'rgba(38,40,42,0.07)');
    grad.addColorStop(1, 'rgba(38,40,42,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  // Tyre scuff arcs.
  g.strokeStyle = 'rgba(40,42,44,0.06)';
  g.lineWidth = 7;
  for (let i = 0; i < 6; i++) {
    const x = rnd() * 1024;
    const y = rnd() * 1024;
    const r = 60 + rnd() * 160;
    g.beginPath();
    g.arc(x, y, r, rnd() * Math.PI * 2, rnd() * 1.2 + 0.4);
    g.stroke();
  }
  // Expansion joints: dark saw-cut lines every 256 px + a light edge.
  for (let i = 0; i <= 4; i++) {
    const p = i * 256;
    g.fillStyle = 'rgba(52,56,60,0.55)';
    g.fillRect(p - 2, 0, 4, 1024);
    g.fillRect(0, p - 2, 1024, 4);
    g.fillStyle = 'rgba(255,255,255,0.10)';
    g.fillRect(p + 2, 0, 2, 1024);
    g.fillRect(0, p + 2, 1024, 2);
  }
  return toTexture(c, [8, 5]);
}

/** Painted wall panels: off-white with vertical seams and grime near the floor. */
export function makeWallTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(512, 512);
  const rnd = mulberry32(77);
  g.fillStyle = '#e6e3dc';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4000; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(90,88,80,0.04)';
    g.fillRect(rnd() * 512, rnd() * 512, 2, 2);
  }
  // Vertical panel seams every 128 px.
  for (let x = 0; x <= 512; x += 128) {
    g.fillStyle = 'rgba(120,116,106,0.35)';
    g.fillRect(x - 1, 0, 2, 512);
  }
  // Horizontal girt line.
  g.fillStyle = 'rgba(120,116,106,0.25)';
  g.fillRect(0, 255, 512, 3);
  // Grime gradient near the floor (bottom of the texture = wall base).
  const grad = g.createLinearGradient(0, 380, 0, 512);
  grad.addColorStop(0, 'rgba(90,84,72,0)');
  grad.addColorStop(1, 'rgba(90,84,72,0.22)');
  g.fillStyle = grad;
  g.fillRect(0, 380, 512, 132);
  return toTexture(c, [10, 1]);
}

/** Sectional dock door: horizontal slats, side rails, big stencilled number. */
export function makeDockDoorTexture(doorNumber: number): THREE.CanvasTexture {
  const [c, g] = canvas(256, 320);
  // Slats.
  for (let y = 0; y < 320; y += 20) {
    const grad = g.createLinearGradient(0, y, 0, y + 20);
    grad.addColorStop(0, '#9aa2ab');
    grad.addColorStop(0.5, '#7d858e');
    grad.addColorStop(1, '#6a727b');
    g.fillStyle = grad;
    g.fillRect(0, y, 256, 20);
    g.fillStyle = 'rgba(20,22,24,0.45)';
    g.fillRect(0, y + 18, 256, 2);
  }
  // Side rails.
  g.fillStyle = '#565e66';
  g.fillRect(0, 0, 10, 320);
  g.fillRect(246, 0, 10, 320);
  // Stencilled door number, high on the door so it stays visible above
  // a backed-in trailer (the lower half of the door is hidden by the truck).
  g.fillStyle = 'rgba(245,247,248,0.95)';
  g.font = 'bold 110px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(doorNumber), 128, 84);
  // Hazard stripe along the bottom edge.
  for (let x = 0; x < 256; x += 32) {
    g.fillStyle = (x / 32) % 2 === 0 ? '#d9a514' : '#22262a';
    g.beginPath();
    g.moveTo(x, 320);
    g.lineTo(x + 16, 296);
    g.lineTo(x + 32, 296);
    g.lineTo(x + 16, 320);
    g.closePath();
    g.fill();
  }
  return toTexture(c);
}

/**
 * Trailer side: plain white aluminium with vertical ribs, top/bottom rails
 * and a reflective strip — no text, no logos.
 */
export function makeTrailerSideTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(512, 256);
  g.fillStyle = '#eef0f1';
  g.fillRect(0, 0, 512, 256);
  const rnd = mulberry32(41);
  for (let i = 0; i < 3000; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(120,126,132,0.05)';
    g.fillRect(rnd() * 512, rnd() * 256, 2, 2);
  }
  // Vertical ribs.
  for (let x = 0; x <= 512; x += 32) {
    g.fillStyle = 'rgba(120,126,132,0.28)';
    g.fillRect(x - 1, 0, 2, 256);
    g.fillStyle = 'rgba(255,255,255,0.5)';
    g.fillRect(x + 1, 0, 1, 256);
  }
  // Top and bottom rails.
  g.fillStyle = '#c9ced2';
  g.fillRect(0, 0, 512, 10);
  g.fillStyle = '#9aa1a7';
  g.fillRect(0, 240, 512, 16);
  // Reflective strip.
  g.fillStyle = '#c8ccd0';
  g.fillRect(0, 210, 512, 5);
  return toTexture(c);
}

/** Trailer rear: two swing doors with hinges, handles and a conspicuity strip. */
export function makeTrailerRearTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#e9ebec';
  g.fillRect(0, 0, 256, 256);
  // Vertical ribs.
  for (let x = 0; x <= 256; x += 32) {
    g.fillStyle = 'rgba(120,126,132,0.25)';
    g.fillRect(x - 1, 0, 2, 256);
  }
  // Door split + horizontal hinge lines.
  g.fillStyle = 'rgba(70,76,82,0.6)';
  g.fillRect(127, 0, 2, 256);
  for (const y of [52, 104, 156, 208]) {
    g.fillRect(0, y, 256, 2);
  }
  // Hinges and handles.
  g.fillStyle = '#6b7280';
  for (const y of [40, 120, 200]) {
    g.fillRect(120, y, 16, 10);
  }
  g.fillStyle = '#4b5563';
  g.fillRect(108, 118, 8, 34);
  g.fillRect(140, 118, 8, 34);
  // Red/white conspicuity strip along the bottom.
  for (let x = 0; x < 256; x += 32) {
    g.fillStyle = (x / 32) % 2 === 0 ? '#b91c1c' : '#e5e7eb';
    g.fillRect(x, 238, 32, 12);
  }
  return toTexture(c);
}

/** Cardboard: kraft base, tape strip down the middle, flap seams, light wear. */
export function makeCardboardTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#b0824f';
  g.fillRect(0, 0, 256, 256);
  const rnd = mulberry32(9);
  for (let i = 0; i < 2200; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(255,235,200,0.05)' : 'rgba(90,60,25,0.06)';
    g.fillRect(rnd() * 256, rnd() * 256, 2, 2);
  }
  // Tape strip.
  g.fillStyle = 'rgba(140,105,60,0.85)';
  g.fillRect(112, 0, 32, 256);
  g.fillStyle = 'rgba(255,240,210,0.18)';
  g.fillRect(112, 0, 4, 256);
  // Flap seams.
  g.fillStyle = 'rgba(90,60,25,0.4)';
  g.fillRect(0, 126, 256, 2);
  g.fillRect(0, 130, 256, 1);
  return toTexture(c);
}

/** Staging-zone floor marking: dashed yellow border on a transparent tile. */
export function makeZoneTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(512, 256);
  g.clearRect(0, 0, 512, 256);
  g.strokeStyle = '#d9a514';
  g.lineWidth = 10;
  g.setLineDash([34, 22]);
  g.strokeRect(14, 14, 484, 228);
  g.setLineDash([]);
  // Corner ticks (solid, so the zone reads even at a glance).
  g.fillStyle = '#d9a514';
  for (const [x, y] of [
    [14, 14],
    [498, 14],
    [14, 242],
    [498, 242],
  ] as const) {
    g.fillRect(x - 12, y - 6, 24, 12);
    g.fillRect(x - 6, y - 12, 12, 24);
  }
  return toTexture(c);
}

/** Keep-clear hatch: diagonal yellow stripes on a transparent tile. */
export function makeHatchTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(256, 256);
  g.clearRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(217,165,20,0.85)';
  g.lineWidth = 14;
  for (let x = -256; x < 512; x += 44) {
    g.beginPath();
    g.moveTo(x, 256);
    g.lineTo(x + 256, 0);
    g.stroke();
  }
  return toTexture(c);
}

/**
 * Standard 600 × 400 × 300 mm (0.60 × 0.30 × 0.40 m) ASRS tote geometry:
 * body + upper stacking collar/lid merged into one geometry with per-vertex
 * shading (lid darker) so a single InstancedMesh renders all rack totes.
 */
export function makeToteGeometry(): THREE.BufferGeometry {
  const body = new THREE.BoxGeometry(0.58, 0.26, 0.38);
  body.translate(0, 0.13, 0);
  paintVertices(body, 1.0);
  const lid = new THREE.BoxGeometry(0.60, 0.04, 0.40);
  lid.translate(0, 0.28, 0);
  paintVertices(lid, 0.62);
  const merged = mergeGeometries([body, lid]);
  body.dispose();
  lid.dispose();
  return merged;
}

function paintVertices(geo: THREE.BufferGeometry, shade: number): void {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade;
    colors[i * 3 + 2] = shade;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}
