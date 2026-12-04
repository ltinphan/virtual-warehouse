import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ACR_AISLES, LEVELS, RACK_HEIGHT, RACK_ROWS, slotFilled, type RackRow } from '../sim/layout';
import { useUI } from '../sim/store';
import { makeToteGeometry } from './textures';

const TOTE_FILL: Record<string, number> = { high: 0.72, medium: 0.52, low: 0.32 };
/** Industrial ASRS plastic totes (cobalt/cyan/slate) + kraft cartons with shaded lids. */
const CONTAINER_PALETTE = [
  '#1d5bbf',
  '#2563eb',
  '#334155',
  '#0284c7',
  '#b07a3e',
  '#c48c46',
  '#9c6b32',
];

function hash01(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

export function rackFill(row: RackRow, fill: number): number {
  let filled = 0;
  let total = 0;
  for (let l = 0; l < row.levels; l++) {
    for (let s = 0; s < row.slotsPerLevel; s++) {
      total++;
      if (slotFilled(row.id, l, s, fill)) filled++;
    }
  }
  return total === 0 ? 0 : filled / total;
}

export function rackUnits(row: RackRow, fill: number): number {
  let units = 0;
  for (let l = 0; l < row.levels; l++) {
    for (let s = 0; s < row.slotsPerLevel; s++) {
      if (slotFilled(row.id, l, s, fill)) {
        units += 10 + Math.floor(hash01(`${row.id}:${l}:${s}:units`) * 17);
      }
    }
  }
  return units;
}

function useToteMesh(fill: number): THREE.InstancedMesh {
  return useMemo(() => {
    // Merged 600x400x300 mm tote body + shaded lid geometry from textures.ts (1 draw call for all ~1,100 totes)
    const geo = makeToteGeometry();
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.62,
      metalness: 0.08,
    });
    let count = 0;
    for (const row of RACK_ROWS) {
      for (let l = 0; l < row.levels; l++) {
        for (let s = 0; s < row.slotsPerLevel; s++) {
          if (slotFilled(row.id, l, s, fill)) count++;
        }
      }
    }
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, count));
    m.castShadow = true;
    m.receiveShadow = true;
    m.raycast = () => undefined;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let i = 0;
    for (const row of RACK_ROWS) {
      const gap = row.length / row.slotsPerLevel;
      for (let l = 0; l < row.levels; l++) {
        for (let s = 0; s < row.slotsPerLevel; s++) {
          if (!slotFilled(row.id, l, s, fill)) continue;
          dummy.position.set(
            row.x - row.length / 2 + gap * (s + 0.5),
            LEVELS[l] + 0.05,
            row.z,
          );
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          m.setMatrixAt(i, dummy.matrix);
          const palIdx = Math.floor(hash01(`${row.id}:${l}:${s}:c`) * CONTAINER_PALETTE.length);
          color.set(CONTAINER_PALETTE[palIdx]);
          m.setColorAt(i, color);
          i++;
        }
      }
    }
    m.count = i;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    return m;
  }, [fill]);
}

function useFrameMesh(): THREE.InstancedMesh {
  return useMemo(() => {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.52, metalness: 0.45 });
    const transforms: Array<{ p: [number, number, number]; s: [number, number, number]; c: string }> = [];

    // Exact 1.45 m double-deep frame depth (uprights centered at +-0.687 m, outer faces +-0.725 m — matches CAD!)
    const halfDepth = 0.687;
    for (const row of RACK_ROWS) {
      const bays = 12;
      const bayLen = row.length / bays;
      // Uprights leave unobstructed 2.0 m bay spans below y=0.90 m so K50 AMRs pass underneath!
      for (let b = 0; b <= bays; b++) {
        const x = row.x - row.length / 2 + bayLen * b;
        for (const dz of [-halfDepth, halfDepth]) {
          transforms.push({ p: [x, RACK_HEIGHT / 2, row.z + dz], s: [0.085, RACK_HEIGHT, 0.075], c: '#3f4d5b' });
        }
        // Horizontal front-to-back cross ties ONLY at shelf levels (y >= 0.90 m, keeping floor clear!)
        for (const y of LEVELS) {
          transforms.push({ p: [x, y, row.z], s: [0.055, 0.045, 1.375], c: '#475569' });
        }
      }
      // Stepped orange ASRS load beams (front, middle, rear) at all 8 levels (0.90 m .. 8.60 m)
      for (const y of LEVELS) {
        for (let b = 0; b < bays; b++) {
          const x = row.x - row.length / 2 + bayLen * (b + 0.5);
          for (const dz of [-halfDepth, 0, halfDepth]) {
            transforms.push({ p: [x, y, row.z + dz], s: [bayLen, 0.085, 0.055], c: '#d96b16' });
          }
        }
      }
    }

    const m = new THREE.InstancedMesh(geo, mat, transforms.length);
    m.castShadow = true;
    m.receiveShadow = true;
    m.raycast = () => undefined;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    transforms.forEach((t, i) => {
      dummy.position.set(...t.p);
      dummy.scale.set(...t.s);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      color.set(t.c);
      m.setColorAt(i, color);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    return m;
  }, []);
}

function useEndProtectorMesh(): THREE.InstancedMesh {
  return useMemo(() => {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial({ color: '#e5a812', roughness: 0.42, metalness: 0.25 });
    const transforms: Array<{ p: [number, number, number]; s: [number, number, number] }> = [];
    for (const row of RACK_ROWS) {
      for (const dx of [-row.length / 2, row.length / 2]) {
        transforms.push({ p: [row.x + dx, 0.26, row.z], s: [0.16, 0.52, 1.50] });
      }
    }
    const m = new THREE.InstancedMesh(geo, mat, transforms.length);
    m.castShadow = true;
    m.receiveShadow = true;
    m.raycast = () => undefined;
    const dummy = new THREE.Object3D();
    transforms.forEach((t, i) => {
      dummy.position.set(...t.p);
      dummy.scale.set(...t.s);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    return m;
  }, []);
}

/** Solid structural steel multi-tote vertical transfer buffer towers at the end of each ACR aisle. */
function AcrTransferBuffers() {
  const postOffsets: Array<[number, number]> = [
    [-0.52, -0.62],
    [0.52, -0.62],
    [-0.52, 0.62],
    [0.52, 0.62],
  ];
  return (
    <group>
      {ACR_AISLES.map((aisle) => {
        const xBuf = aisle.block === 'A' ? aisle.transferX - 1.35 : aisle.transferX + 1.35;
        return (
          <group key={aisle.id} position={[xBuf, 0, aisle.z]}>
            {/* Solid steel 4-corner upright posts + top header cap */}
            {postOffsets.map(([px, pz], pIdx) => (
              <mesh key={pIdx} position={[px, 2.2, pz]} castShadow receiveShadow>
                <boxGeometry args={[0.07, 4.4, 0.07]} />
                <meshStandardMaterial color="#1e293b" roughness={0.48} metalness={0.55} />
              </mesh>
            ))}
            <mesh position={[0, 4.42, 0]} castShadow receiveShadow>
              <boxGeometry args={[1.14, 0.08, 1.34]} />
              <meshStandardMaterial color="#334155" roughness={0.45} metalness={0.5} />
            </mesh>
            {[0.88, 1.68, 2.48, 3.28].map((y, idx) => (
              <group key={idx} position={[0, y, 0]}>
                <mesh castShadow receiveShadow>
                  <boxGeometry args={[1.04, 0.06, 1.24]} />
                  <meshStandardMaterial color="#0284c7" roughness={0.45} metalness={0.35} />
                </mesh>
                {idx < 2 && (
                  <mesh position={[0, 0.18, 0]} castShadow>
                    <boxGeometry args={[0.60, 0.30, 0.40]} />
                    <meshStandardMaterial color={idx === 0 ? '#1d5bbf' : '#b48248'} roughness={0.6} />
                  </mesh>
                )}
              </group>
            ))}
          </group>
        );
      })}
    </group>
  );
}

function RackHitBoxes() {
  const select = useUI((s) => s.select);
  return (
    <group>
      {RACK_ROWS.map((row) => (
        <mesh
          key={row.id}
          position={[row.x, RACK_HEIGHT / 2, row.z]}
          onClick={(e) => {
            e.stopPropagation();
            select({ type: 'rack', id: row.id });
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            document.body.style.cursor = 'pointer';
          }}
          onPointerOut={() => {
            document.body.style.cursor = 'auto';
          }}
        >
          <boxGeometry args={[row.length, RACK_HEIGHT, 1.5]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

export function Racks() {
  const quality = useUI((s) => s.quality);
  const fill = TOTE_FILL[quality];
  const totes = useToteMesh(fill);
  const frames = useFrameMesh();
  const protectors = useEndProtectorMesh();
  const group = useRef<THREE.Group>(null);

  useLayoutEffect(() => {
    return () => {
      totes.geometry.dispose();
      (totes.material as THREE.Material).dispose();
      totes.dispose();
      frames.geometry.dispose();
      (frames.material as THREE.Material).dispose();
      frames.dispose();
      protectors.geometry.dispose();
      (protectors.material as THREE.Material).dispose();
      protectors.dispose();
    };
  }, [totes, frames, protectors]);

  return (
    <group ref={group}>
      <primitive object={totes} />
      <primitive object={frames} />
      <primitive object={protectors} />
      <AcrTransferBuffers />
      <RackHitBoxes />
    </group>
  );
}
