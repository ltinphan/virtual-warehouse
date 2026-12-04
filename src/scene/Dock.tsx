import { useMemo } from 'react';
import * as THREE from 'three';
import { DOCK_DOORS, HALL } from '../sim/layout';
import { useUI } from '../sim/store';
import { SimReadyPalletJack, SimReadyProp } from './SimReadyModels';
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
    () => new THREE.MeshStandardMaterial({ color: '#eef0f1', roughness: 0.42, metalness: 0.12 }),
    [],
  );
  const side = useMemo(
    () => new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.45, metalness: 0.15 }),
    [sideTex],
  );
  const rear = useMemo(
    () => new THREE.MeshStandardMaterial({ map: rearTex, roughness: 0.5, metalness: 0.2 }),
    [rearTex],
  );
  const dark = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.85 }),
    [],
  );
  const hub = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.35, metalness: 0.7 }),
    [],
  );
  const glass = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.08, metalness: 0.9 }),
    [],
  );
  const steel = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#6b7280', roughness: 0.45, metalness: 0.6 }),
    [],
  );
  const headlight = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#fef9c3',
        emissive: '#fde68a',
        emissiveIntensity: 0.9,
      }),
    [],
  );
  const dx = HALL.x - 50;
  const trailerMats = [white, rear, white, dark, side, side];
  const wheels: Array<[number, number]> = [
    [39.5 + dx, -1.0],
    [39.5 + dx, 1.0],
    [44.5 + dx, -1.0],
    [44.5 + dx, 1.0],
    [47.6 + dx, -1.0],
    [47.6 + dx, 1.0],
  ];
  return (
    <group position={[0, 0, z]}>
      <mesh position={[42 + dx, 2.0, 0]} castShadow receiveShadow material={trailerMats}>
        <boxGeometry args={[8, 3.2, 2.6]} />
      </mesh>
      {[-0.95, 0.95].map((dz) => (
        <group key={dz}>
          <mesh position={[39.6 + dx, 0.5, dz]} castShadow material={steel}>
            <boxGeometry args={[0.12, 1.0, 0.12]} />
          </mesh>
          <mesh position={[39.6 + dx, 0.04, dz]} material={dark}>
            <boxGeometry args={[0.35, 0.08, 0.3]} />
          </mesh>
        </group>
      ))}
      <mesh position={[47.4 + dx, 1.5, 0]} castShadow receiveShadow material={white}>
        <boxGeometry args={[2.2, 2.6, 2.4]} />
      </mesh>
      <mesh position={[48.9 + dx, 0.95, 0]} castShadow receiveShadow material={white}>
        <boxGeometry args={[1.0, 1.1, 2.2]} />
      </mesh>
      <mesh position={[48.55 + dx, 2.05, 0]} rotation={[0, 0, -0.22]} castShadow material={glass}>
        <boxGeometry args={[0.08, 1.15, 2.1]} />
      </mesh>
      {[-1.21, 1.21].map((dz) => (
        <mesh key={dz} position={[47.6 + dx, 2.1, dz]} material={glass}>
          <boxGeometry args={[1.2, 0.7, 0.05]} />
        </mesh>
      ))}
      <mesh position={[49.42 + dx, 0.9, 0]} castShadow material={dark}>
        <boxGeometry args={[0.1, 0.7, 1.8]} />
      </mesh>
      <mesh position={[49.5 + dx, 0.42, 0]} castShadow material={steel}>
        <boxGeometry args={[0.18, 0.4, 2.3]} />
      </mesh>
      {[-0.8, 0.8].map((dz) => (
        <mesh key={dz} position={[49.45 + dx, 1.15, dz]} material={headlight}>
          <boxGeometry args={[0.06, 0.18, 0.32]} />
        </mesh>
      ))}
      {[-1.3, 1.3].map((dz) => (
        <mesh key={dz} position={[48.3 + dx, 2.25, dz]} castShadow material={dark}>
          <boxGeometry args={[0.12, 0.3, 0.08]} />
        </mesh>
      ))}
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
  const top = Math.max(...boxes.map(([, y, h]) => y + h / 2));
  return (
    <group position={[x, 0, z]} rotation={[0, ry, 0]}>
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

/** East wall with 5 numbered dock doors, bumpers, levelers, plain ribbed trailers, shrink-wrapped pallets, and SimReady pallet jacks. */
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

  const segments: Array<[number, number, number, number]> = [];
  const edges = [-HALL.z, -22, -18, -12, -8, -2, 2, 8, 12, 18, 22, HALL.z];
  for (let i = 0; i < edges.length; i += 2) {
    const z0 = edges[i];
    const z1 = edges[i + 1];
    segments.push([(z0 + z1) / 2, z1 - z0, HALL.wallH / 2, HALL.wallH]);
  }
  const lintelH = HALL.wallH - 5;

  return (
    <group>
      {segments.map(([zc, len, yc, h], i) => (
        <mesh key={i} position={[HALL.x, yc, zc]} receiveShadow material={wallMat}>
          <boxGeometry args={[0.4, h, len]} />
        </mesh>
      ))}
      {DOCK_DOORS.map((z, i) => (
        <group key={z}>
          <mesh position={[HALL.x, 5 + lintelH / 2, z]} receiveShadow material={wallMat}>
            <boxGeometry args={[0.4, lintelH, 4]} />
          </mesh>
          <mesh position={[HALL.x - 0.3, 2.5, z]} material={doorMats[i]}>
            <boxGeometry args={[0.2, 5, 4]} />
          </mesh>
          {[-2.25, 2.25].map((dz) => (
            <mesh key={dz} position={[HALL.x - 0.45, 0.55, z + dz]} castShadow material={bumperMat}>
              <boxGeometry args={[0.25, 1.1, 0.5]} />
            </mesh>
          ))}
          <mesh position={[HALL.x - 1.0, 0.1, z]} receiveShadow material={levelerMat}>
            <boxGeometry args={[1.0, 0.08, 3.4]} />
          </mesh>
          {(z !== 0 || quality === 'low') && <Truck z={z} />}
        </group>
      ))}

      {/* Shrink-wrapped & open cardboard pallet stacks along staging lanes */}
      <PalletStack
        x={30.5}
        z={-19.5}
        ry={0.05}
        wrapped
        boxes={[
          [0, 0.5, 1.0, 1.1],
          [0, 1.4, 0.8, 1.0],
        ]}
      />
      <PalletStack
        x={30.5}
        z={-11.0}
        ry={0.25}
        wrapped={false}
        boxes={[
          [-0.2, 0.45, 0.9, 0.9],
          [0.25, 0.4, 0.8, 0.7],
        ]}
      />
      <PalletStack
        x={30.5}
        z={-1.5}
        ry={-0.15}
        wrapped
        boxes={[
          [0, 0.6, 1.2, 1.15],
          [0, 1.6, 0.8, 0.9],
        ]}
      />
      <PalletStack
        x={30.5}
        z={9.5}
        ry={0.2}
        wrapped
        boxes={[
          [0, 0.5, 1.0, 1.1],
          [0, 1.35, 0.7, 0.9],
        ]}
      />

      {/* NVIDIA SimReady Low-Profile Pallet Jacks */}
      <group position={[34.5, 0, -9.2]} rotation={[0, 0.45, 0]}>
        <SimReadyPalletJack lowDetail={quality === 'low'} />
      </group>
      <group position={[34.8, 0, 11.5]} rotation={[0, -0.6, 0]}>
        <SimReadyPalletJack lowDetail={quality === 'low'} />
      </group>

      {/* NVIDIA SimReady Dock Safety Gates, Dock Ramps, Bollards & OpenRobotics Freight Delivery Truck */}
      {DOCK_DOORS.map((dz, idx) => (
        <group key={`dock-props-${dz}`}>
          <SimReadyProp
            file="models/simready/dock_safety_gate.glb"
            targetHeight={1.18}
            position={[HALL.x - 1.15, 0, dz]}
            rotation={[0, Math.PI / 2, 0]}
            lowDetail={quality === 'low'}
          />
          {idx % 2 === 0 && (
            <SimReadyProp
              file="models/simready/dock_ramp.glb"
              targetHeight={0.45}
              position={[HALL.x - 2.35, 0, dz]}
              rotation={[0, Math.PI / 2, 0]}
              lowDetail={quality === 'low'}
            />
          )}
          <SimReadyProp
            file="models/fuel/safety_bollard.glb"
            targetHeight={0.96}
            position={[HALL.x - 0.85, 0, dz - 2.25]}
            lowDetail={quality === 'low'}
          />
          <SimReadyProp
            file="models/fuel/safety_bollard.glb"
            targetHeight={0.96}
            position={[HALL.x - 0.85, 0, dz + 2.25]}
            lowDetail={quality === 'low'}
          />
        </group>
      ))}

      {/* OpenRobotics Freight Delivery Truck (CC-BY-4.0) docked inside Bay 3 (z = 0) */}
      <SimReadyProp
        file="models/fuel/delivery_truck.glb"
        targetHeight={3.25}
        position={[HALL.x - 5.2, 0, 0]}
        lowDetail={quality === 'low'}
      />
    </group>
  );
}
