import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ACR_AISLES, LEVELS, RACK_HEIGHT, RACK_ROWS, slotFilled, type RackRow } from '../sim/layout';
import { useUI } from '../sim/store';
import { makeToteGeometry } from './textures';

const TOTE_FILL: Record<string, number> = { high: 0.74, medium: 0.54, low: 0.34 };
/** Mixed industrial plastic totes (blue/slate) and corrugated cartons (amber/kraft). */
const CONTAINER_PALETTE = [
  '#1e40af', // deep industrial blue tote
  '#2563eb', // bright ASRS blue tote
  '#334155', // slate grey conductive tote
  '#0284c7', // cyan-blue bin
  '#b07a3e', // corrugated carton
  '#c48c46', // kraft carton
  '#9c6b32', // dark kraft box
];

function hash01(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

/** One rack row's fill ratio (deterministic, for the info panel). */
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

/** Simulated stored units in a row: each filled tote/carton holds 10–26 SKU units. */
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
    // Body + darker lid, merged (v1.2 realism) — one draw call for every tote.
    // Vertex colors (lid 0.62×) multiply the per-instance palette colour.
    const geo = makeToteGeometry();
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.04,
      envMapIntensity: 0.4,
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
          const hVar = 0.78 + hash01(`${row.id}:${l}:${s}:h`) * 0.42;
          const wVar = 0.86 + hash01(`${row.id}:${l}:${s}:w`) * 0.22;
          // makeToteGeometry sits on y=0 (body 0..0.5 + lid to 0.58), so the
          // base goes on the shelf beam top; scale varies the tote size.
          dummy.position.set(
            row.x - row.length / 2 + gap * (s + 0.5),
            LEVELS[l] + 0.02,
            row.z,
          );
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(wVar, hVar, 0.95);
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
    const mat = new THREE.MeshStandardMaterial({ color: '#5c6b7a', roughness: 0.55, metalness: 0.42 });
    const transforms: Array<{ p: [number, number, number]; s: [number, number, number]; c?: string }> = [];

    for (const row of RACK_ROWS) {
      const bays = 12;
      const bayLen = row.length / bays;
      // Uprights + yellow base column guards
      for (let b = 0; b <= bays; b++) {
        const x = row.x - row.length / 2 + bayLen * b;
        for (const dz of [-0.58, 0.58]) {
          transforms.push({ p: [x, RACK_HEIGHT / 2, row.z + dz], s: [0.11, RACK_HEIGHT, 0.11], c: '#475569' });
        }
        if (b === 0 || b === bays) {
          for (const dz of [-0.62, 0.62]) {
            transforms.push({ p: [x, 0.35, row.z + dz], s: [0.18, 0.7, 0.18], c: '#eab308' });
          }
        }
      }
      // Horizontal shelf load beams (orange-amber ASRS beam accent on front/back)
      for (const y of LEVELS) {
        for (let b = 0; b < bays; b++) {
          const x = row.x - row.length / 2 + bayLen * (b + 0.5);
          for (const dz of [-0.58, 0.58]) {
            transforms.push({ p: [x, y, row.z + dz], s: [bayLen, 0.11, 0.07], c: '#d97706' });
          }
        }
      }
      // Top tie-bars across the top of the high-bay rack
      for (let b = 0; b <= bays; b += 2) {
        const x = row.x - row.length / 2 + bayLen * b;
        transforms.push({ p: [x, RACK_HEIGHT - 0.08, row.z], s: [0.09, 0.09, 1.24], c: '#475569' });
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
      color.set(t.c ?? '#5c6b7a');
      m.setColorAt(i, color);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    return m;
  }, []);
}

/** Multi-tote vertical transfer buffer towers at the end of each ACR aisle. */
function AcrTransferBuffers() {
  return (
    <group>
      {ACR_AISLES.map((aisle) => {
        const xBuf = aisle.block === 'A' ? aisle.transferX - 1.35 : aisle.transferX + 1.35;
        return (
          <group key={aisle.id} position={[xBuf, 0, aisle.z]}>
            {/* Vertical buffer frame */}
            <mesh position={[0, 2.1, 0]} castShadow receiveShadow>
              <boxGeometry args={[1.1, 4.2, 1.35]} />
              <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.45} wireframe />
            </mesh>
            {[0.85, 1.65, 2.45, 3.25].map((y, idx) => (
              <group key={idx} position={[0, y, 0]}>
                <mesh castShadow>
                  <boxGeometry args={[1.05, 0.08, 1.25]} />
                  <meshStandardMaterial color="#0284c7" roughness={0.45} metalness={0.35} />
                </mesh>
                {idx < 2 && (
                  <mesh position={[0, 0.24, 0]} castShadow>
                    <boxGeometry args={[0.72, 0.36, 0.68]} />
                    <meshStandardMaterial color={idx === 0 ? '#2563eb' : '#b07a3e'} roughness={0.65} />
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
  const group = useRef<THREE.Group>(null);

  useLayoutEffect(() => {
    return () => {
      totes.geometry.dispose();
      (totes.material as THREE.Material).dispose();
      totes.dispose();
      frames.geometry.dispose();
      (frames.material as THREE.Material).dispose();
      frames.dispose();
    };
  }, [totes, frames]);

  return (
    <group ref={group}>
      <primitive object={totes} />
      <primitive object={frames} />
      <AcrTransferBuffers />
      <RackHitBoxes />
    </group>
  );
}
