import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { LEVELS, RACK_HEIGHT, RACK_ROWS, slotFilled, type RackRow } from '../sim/layout';
import { useUI } from '../sim/store';

const TOTE_FILL: Record<string, number> = { high: 0.7, medium: 0.5, low: 0.32 };
const TOTE_COLORS = ['#b07a3e', '#c08a45', '#9c6b32', '#c99a55', '#a8703a'];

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

/**
 * Simulated stored units in a row: each filled tote holds 8–20 units
 * (deterministic per slot, so the number is stable across runs).
 */
export function rackUnits(row: RackRow, fill: number): number {
  let units = 0;
  for (let l = 0; l < row.levels; l++) {
    for (let s = 0; s < row.slotsPerLevel; s++) {
      if (slotFilled(row.id, l, s, fill)) {
        units += 8 + Math.floor(hash01(`${row.id}:${l}:${s}:units`) * 13);
      }
    }
  }
  return units;
}

function useToteMesh(fill: number): THREE.InstancedMesh {
  const mesh = useMemo(() => {
    const geo = new THREE.BoxGeometry(0.9, 0.55, 0.75);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.05 });
    // Count filled slots first so the instance buffer is exact.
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
            LEVELS[l] + 0.28,
            row.z,
          );
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          m.setMatrixAt(i, dummy.matrix);
          color.set(TOTE_COLORS[Math.floor(hash01(`${row.id}:${l}:${s}`) * TOTE_COLORS.length)]);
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
  return mesh;
}

function useFrameMesh(): THREE.InstancedMesh {
  const mesh = useMemo(() => {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial({ color: '#7d8a96', roughness: 0.6, metalness: 0.35 });
    const transforms: Array<{ p: [number, number, number]; s: [number, number, number] }> = [];
    for (const row of RACK_ROWS) {
      const bays = 10;
      const bayLen = row.length / bays;
      // Uprights at each bay boundary, both faces.
      for (let b = 0; b <= bays; b++) {
        const x = row.x - row.length / 2 + bayLen * b;
        for (const dz of [-0.55, 0.55]) {
          transforms.push({ p: [x, RACK_HEIGHT / 2, row.z + dz], s: [0.12, RACK_HEIGHT, 0.12] });
        }
      }
      // Beams at each level, both faces.
      for (const y of LEVELS) {
        for (let b = 0; b < bays; b++) {
          const x = row.x - row.length / 2 + bayLen * (b + 0.5);
          for (const dz of [-0.55, 0.55]) {
            transforms.push({ p: [x, y, row.z + dz], s: [bayLen, 0.14, 0.08] });
          }
        }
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
  return mesh;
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
          <boxGeometry args={[row.length, RACK_HEIGHT, 1.6]} />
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
      <RackHitBoxes />
    </group>
  );
}
