import { useMemo } from 'react';
import * as THREE from 'three';
import { DOCK_DOORS, HALL } from '../sim/layout';
import { useUI } from '../sim/store';
import { SimReadyPalletJack } from './SimReadyModels';
import {
  makeCardboardTexture,
  makeDockDoorTexture,
  makeTrailerRearTexture,
  makeTrailerSideTexture,
  makeWallTexture,
} from './textures';

function Truck({ z }: { z: number }) {
  const sideTex = useMemo(() => makeTrailerSideTexture(), []);
  const rearTex = useMemo(() => makeTrailerRearTexture(), []);
  const white = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#eef0f1', roughness: 0.45, metalness: 0.15 }),
    [],
  );
  const side = useMemo(
    () => new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.45, metalness: 0.15 }),
    [sideTex],
  );
  const rear = useMemo(
    () => new THREE.MeshStandardMaterial({ map: rearTex, roughness: 0.45, metalness: 0.15 }),
    [rearTex],
  );
  const dark = useMemo(() => new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.9 }), []);
  const steel = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#6b7280', roughness: 0.4, metalness: 0.6 }),
    [],
  );
  const hub = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#9aa1a7', roughness: 0.35, metalness: 0.7 }),
    [],
  );
  const glass = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#182230',
        roughness: 0.12,
        metalness: 0.6,
        envMapIntensity: 1.4,
      }),
    [],
  );
  const headlight = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#fff8d0',
        emissive: '#ffedb0',
        emissiveIntensity: 2.2,
        roughness: 0.3,
      }),
    [],
  );
  // Box material order: +x, -x, +y, -y, +z, -z. Rear (-x) faces the hall.
  const trailerMats = [white, rear, white, dark, side, side];
  // Hall grew in v2 (x=52 vs 50) — shift the whole truck east to stay backed
  // into its door.
  const xBase = HALL.x - 50;
  const wheels: Array<[number, number]> = [
    [39.5 + xBase, -1.0],
    [39.5 + xBase, 1.0],
    [44.5 + xBase, -1.0],
    [44.5 + xBase, 1.0],
    [47.6 + xBase, -1.0],
    [47.6 + xBase, 1.0],
  ];
  return (
    <group position={[0, 0, z]}>
      {/* trailer */}
      <mesh position={[42 + xBase, 2.0, 0]} castShadow receiveShadow material={trailerMats}>
        <boxGeometry args={[8, 3.2, 2.6]} />
      </mesh>
      {/* chassis rail + landing gear */}
      <mesh position={[42 + xBase, 0.55, 0]} castShadow material={dark}>
        <boxGeometry args={[8.5, 0.25, 1.6]} />
      </mesh>
      {[-0.9, 0.9].map((dz) => (
        <group key={dz}>
          <mesh position={[39.6 + xBase, 0.5, dz]} castShadow material={steel}>
            <boxGeometry args={[0.12, 1.0, 0.12]} />
          </mesh>
          <mesh position={[39.6 + xBase, 0.04, dz]} material={dark}>
            <boxGeometry args={[0.35, 0.08, 0.3]} />
          </mesh>
        </group>
      ))}
      {/* cab: main box + hood */}
      <mesh position={[47.4 + xBase, 1.5, 0]} castShadow receiveShadow material={white}>
        <boxGeometry args={[2.2, 2.6, 2.4]} />
      </mesh>
      <mesh position={[48.9 + xBase, 0.95, 0]} castShadow receiveShadow material={white}>
        <boxGeometry args={[1.0, 1.1, 2.2]} />
      </mesh>
      {/* windshield (tilted, glossy) + side windows */}
      <mesh position={[48.55 + xBase, 2.05, 0]} rotation={[0, 0, -0.22]} castShadow material={glass}>
        <boxGeometry args={[0.08, 1.15, 2.1]} />
      </mesh>
      {[-1.21, 1.21].map((dz) => (
        <mesh key={dz} position={[47.6 + xBase, 2.1, dz]} material={glass}>
          <boxGeometry args={[1.2, 0.7, 0.05]} />
        </mesh>
      ))}
      {/* grille, bumper, headlights, mirrors */}
      <mesh position={[49.42 + xBase, 0.9, 0]} castShadow material={dark}>
        <boxGeometry args={[0.1, 0.7, 1.8]} />
      </mesh>
      <mesh position={[49.5 + xBase, 0.42, 0]} castShadow material={steel}>
        <boxGeometry args={[0.18, 0.4, 2.3]} />
      </mesh>
      {[-0.8, 0.8].map((dz) => (
        <mesh key={dz} position={[49.45 + xBase, 1.15, dz]} material={headlight}>
          <boxGeometry args={[0.06, 0.18, 0.32]} />
        </mesh>
      ))}
      {[-1.3, 1.3].map((dz) => (
        <mesh key={dz} position={[48.3 + xBase, 2.25, dz]} castShadow material={dark}>
          <boxGeometry args={[0.12, 0.3, 0.08]} />
        </mesh>
      ))}
      {/* wheels with hubcaps */}
      {wheels.map(([x, dz], i) => (
        <group key={i} position={[x, 0.45, dz]} rotation={[Math.PI / 2, 0, 0]}>
          <mesh castShadow material={dark}>
            <cylinderGeometry args={[0.45, 0.45, 0.3, 16]} />
          </mesh>
          <mesh position={[0, 0.16, 0]} material={hub}>
            <cylinderGeometry args={[0.22, 0.22, 0.32, 12]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Wood pallet + stacked cardboard boxes, some shrink-wrapped. */
function PalletStack({
  x,
  z,
  ry,
  wrapped,
  boxes,
}: {
  x: number;
  z: number;
  ry: number;
  wrapped: boolean;
  boxes: Array<[number, number, number, number]>;
}) {
  const cardboard = useMemo(() => makeCardboardTexture(), []);
  const boxMat = useMemo(
    () => new THREE.MeshStandardMaterial({ map: cardboard, roughness: 0.85 }),
    [cardboard],
  );
  const wood = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#a08050', roughness: 0.9 }),
    [],
  );
  const wrap = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#eef2f4',
        transparent: true,
        opacity: 0.28,
        roughness: 0.15,
        metalness: 0,
      }),
    [],
  );
  // Stack height from the tallest box top.
  const top = Math.max(...boxes.map(([, y, h]) => y + h / 2));
  return (
    <group position={[x, 0, z]} rotation={[0, ry, 0]}>
      {/* pallet: deck + stringers */}
      <mesh position={[0, 0.13, 0]} castShadow receiveShadow material={wood}>
        <boxGeometry args={[1.3, 0.05, 1.3]} />
      </mesh>
      {[-0.5, 0, 0.5].map((dz) => (
        <mesh key={dz} position={[0, 0.05, dz]} castShadow material={wood}>
          <boxGeometry args={[1.3, 0.08, 0.12]} />
        </mesh>
      ))}
      {boxes.map(([bx, by, bh, bw], i) => (
        <mesh key={i} position={[bx, 0.16 + by, 0]} castShadow receiveShadow material={boxMat}>
          <boxGeometry args={[bw, bh, bw]} />
        </mesh>
      ))}
      {wrapped && (
        <mesh position={[0, 0.16 + top / 2, 0]} material={wrap}>
          <boxGeometry args={[1.25, top, 1.25]} />
        </mesh>
      )}
    </group>
  );
}

/** East wall with 5 numbered dock doors, 5 trucks, pallet staging lanes, SimReady pallet jacks. */
export function Dock() {
  const quality = useUI((s) => s.quality);
  const wallTex = useMemo(() => makeWallTexture(), []);
  const wallMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: wallTex,
        roughness: 0.92,
        envMapIntensity: 0.25,
      }),
    [wallTex],
  );
  const doorTexs = useMemo(() => DOCK_DOORS.map((_, i) => makeDockDoorTexture(i + 1)), []);
  const doorMats = useMemo(
    () => doorTexs.map((t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.7, metalness: 0.25 })),
    [doorTexs],
  );
  const bumperMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 1 }),
    [],
  );
  const levelerMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#4b5563', roughness: 0.45, metalness: 0.5 }),
    [],
  );
  // Wall segments between doors (doors are 4 wide, 5 high; wall is HALL.wallH high).
  const segments: Array<[number, number, number, number]> = []; // [zCenter, length, yCenter, height]
  const edges = [-HALL.z, -22, -18, -12, -8, -2, 2, 8, 12, 18, 22, HALL.z];
  for (let i = 0; i < edges.length; i += 2) {
    const z0 = edges[i];
    const z1 = edges[i + 1];
    segments.push([(z0 + z1) / 2, z1 - z0, HALL.wallH / 2, HALL.wallH]);
  }
  return (
    <group>
      {segments.map(([zc, len, yc, h], i) => (
        <mesh key={i} position={[HALL.x, yc, zc]} receiveShadow material={wallMat}>
          <boxGeometry args={[0.4, h, len]} />
        </mesh>
      ))}
      {DOCK_DOORS.map((z, i) => (
        <group key={z}>
          {/* lintel above the door */}
          <mesh position={[HALL.x, 7.75, z]} receiveShadow material={wallMat}>
            <boxGeometry args={[0.4, HALL.wallH - 5, 4]} />
          </mesh>
          {/* numbered sectional door */}
          <mesh position={[HALL.x - 0.3, 2.5, z]} material={doorMats[i]}>
            <boxGeometry args={[0.2, 5, 4]} />
          </mesh>
          {/* rubber bumpers flanking the door */}
          {[-2.25, 2.25].map((dz) => (
            <mesh key={dz} position={[HALL.x - 0.45, 0.55, z + dz]} castShadow material={bumperMat}>
              <boxGeometry args={[0.25, 1.1, 0.5]} />
            </mesh>
          ))}
          {/* dock leveler plate at the door base */}
          <mesh position={[HALL.x - 1.0, 0.1, z]} receiveShadow material={levelerMat}>
            <boxGeometry args={[1.0, 0.08, 3.4]} />
          </mesh>
          <Truck z={z} />
        </group>
      ))}

      {/* Staging floor markings + pallet stacks (v2 lanes) */}
      {[
        [29.5, -18.5],
        [29.5, -12.0],
        [29.5, -5.0],
        [29.5, 1.5],
        [29.5, 8.5],
      ].map(([px, pz], idx) => (
        <group key={idx}>
          <mesh position={[px, 0.015, pz]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[2.2, 1.8]} />
            <meshStandardMaterial color="#eab308" roughness={0.85} />
          </mesh>
          <mesh position={[px, 0.02, pz]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[1.9, 1.5]} />
            <meshStandardMaterial color="#dfe3e6" roughness={0.9} />
          </mesh>
          {idx % 2 === 0 && (
            <PalletStack
              x={px}
              z={pz}
              ry={0}
              wrapped={idx === 2}
              boxes={[
                [0, 0.5, 1.0, 1.1],
                [0, 1.4, 0.8, 1.0],
              ]}
            />
          )}
        </group>
      ))}

      {/* NVIDIA SimReady Low-Profile Pallet Jacks staged alongside dock buffer */}
      <group position={[33.5, 0, -9.2]} rotation={[0, 0.45, 0]}>
        <SimReadyPalletJack lowDetail={quality === 'low'} />
      </group>
      <group position={[33.8, 0, 11.2]} rotation={[0, -0.6, 0]}>
        <SimReadyPalletJack lowDetail={quality === 'low'} />
      </group>

      {/* pallet stacks near the dock + staging area */}
      <PalletStack
        x={36}
        z={-26}
        ry={0}
        wrapped
        boxes={[
          [0, 0.5, 1.0, 1.1],
          [0, 1.4, 0.8, 1.0],
        ]}
      />
      <PalletStack
        x={36}
        z={-24.2}
        ry={0.4}
        wrapped={false}
        boxes={[
          [-0.2, 0.45, 0.9, 0.9],
          [0.25, 0.4, 0.8, 0.7],
        ]}
      />
      <PalletStack
        x={38.5}
        z={-26}
        ry={0.8}
        wrapped
        boxes={[
          [0, 0.6, 1.2, 1.15],
          [0, 1.6, 0.8, 0.9],
        ]}
      />
      <PalletStack
        x={2}
        z={5.5}
        ry={0.2}
        wrapped
        boxes={[
          [0, 0.5, 1.0, 1.1],
          [0, 1.35, 0.7, 0.9],
        ]}
      />
      <PalletStack
        x={10}
        z={-1}
        ry={-0.3}
        wrapped={false}
        boxes={[
          [0, 0.45, 0.9, 1.0],
          [0.1, 1.25, 0.7, 0.8],
        ]}
      />
    </group>
  );
}
