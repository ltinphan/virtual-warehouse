import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { PEAK_WAVE_BOOST, sim } from '../sim/engine';
import { ACR_CHARGERS, CHARGERS, CONVEYORS, STATIONS, type Station as StationDef } from '../sim/layout';
import { useUI } from '../sim/store';
import { SimReadyRoboticArm, useBlenderKitClone } from './SimReadyModels';
import { makeCardboardTexture } from './textures';

/** Sample a closed polyline (x/z points) by arc length, 0..1. */
function sampleLoop(points: Array<[number, number]>, u: number): { x: number; z: number; angle: number } {
  const pts = points.map(([x, z]) => new THREE.Vector2(x, z));
  const segs: number[] = [];
  let total = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const len = a.distanceTo(b);
    segs.push(len);
    total += len;
  }
  let d = (((u % 1) + 1) % 1) * total;
  for (let i = 0; i < pts.length; i++) {
    if (d <= segs[i] || i === pts.length - 1) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const k = segs[i] === 0 ? 0 : d / segs[i];
      const x = a.x + (b.x - a.x) * k;
      const z = a.y + (b.y - a.y) * k;
      return { x, z, angle: Math.atan2(b.x - a.x, b.y - a.y) };
    }
    d -= segs[i];
  }
  return { x: pts[0].x, z: pts[0].y, angle: 0 };
}

function StationHitBox({ station, w = 5.5, h = 4.2, d = 4.6 }: { station: StationDef; w?: number; h?: number; d?: number }) {
  const select = useUI((s) => s.select);
  return (
    <mesh
      position={[0, h / 2, 0]}
      onClick={(e) => {
        e.stopPropagation();
        select({ type: 'station', id: station.id });
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
      }}
    >
      <boxGeometry args={[w, h, d]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  );
}

/** WS1: Blender-modeled Simultaneous 4-Tote Vertical Loader (`multi_tote_loader.glb`). */
function LoaderStation({ station }: { station: StationDef }) {
  const quality = useUI((s) => s.quality);
  const kit = useBlenderKitClone('models/kit/multi_tote_loader.glb', [], quality !== 'low');
  const extractor = useMemo(() => kit?.getObjectByName('MTL_Extractor') ?? null, [kit]);

  // Driven by the sim clock so the extractor freezes while the sim is paused.
  useFrame(() => {
    if (extractor) {
      // 4-tray carriage height span is 1.98 m (3*0.56 + 0.30); base y in [0.95, 2.25] keeps top <= 4.23 m (< 4.35 m cap)
      extractor.position.y = 0.95 + (Math.sin(sim.simClockSec * 1.5) * 0.5 + 0.5) * 1.3;
    }
  });

  return (
    <group position={[station.x, 0, station.z]}>
      <StationHitBox station={station} w={6.2} h={4.8} d={4.6} />
      {kit && <primitive object={kit} />}
    </group>
  );
}

/** WS3: Blender-modeled U-Shaped Goods-to-Person Station (`upick_station.glb`). */
function UPickingStation({ station }: { station: StationDef }) {
  const quality = useUI((s) => s.quality);
  const kit = useBlenderKitClone('models/kit/upick_station.glb', ['UPick_Light_Strip'], quality !== 'low');
  const lightStrip = useMemo(
    () => (kit?.getObjectByName('UPick_Light_Strip') as THREE.Mesh | undefined) ?? null,
    [kit],
  );

  // Driven by the sim clock so the lamps freeze while the sim is paused.
  useFrame(() => {
    if (lightStrip && (lightStrip.material as THREE.MeshStandardMaterial).emissiveIntensity !== undefined) {
      (lightStrip.material as THREE.MeshStandardMaterial).emissiveIntensity =
        1.0 + 0.65 * Math.sin(sim.simClockSec * 3.5);
    }
  });

  return (
    <group position={[station.x, 0, station.z]}>
      <StationHitBox station={station} w={7.5} h={3.8} d={5.2} />
      {kit && <primitive object={kit} />}
    </group>
  );
}

/** WS2: Blender-modeled DWS Vision Tunnel (`outbound_dws_cell.glb`) + SimReady Robotic Arm Cell. */
function OutboundLoopStation({ station }: { station: StationDef }) {
  const armTurret = useRef<THREE.Group>(null);
  const quality = useUI((s) => s.quality);
  const kit = useBlenderKitClone('models/kit/outbound_dws_cell.glb', [], quality !== 'low');
  const cardboardTex = useMemo(() => makeCardboardTexture(), []);
  const boxMat = useMemo(
    () => new THREE.MeshStandardMaterial({ map: cardboardTex, roughness: 0.82 }),
    [cardboardTex],
  );

  // Driven by the sim clock so the arm freezes while the sim is paused.
  useFrame(() => {
    if (armTurret.current) {
      armTurret.current.rotation.y = Math.sin(sim.simClockSec * 1.15) * 0.85;
    }
  });

  return (
    <group position={[station.x, 0, station.z]}>
      <StationHitBox station={station} w={8.5} h={3.8} d={5.2} />
      {kit && <primitive object={kit} />}

      <group position={[1.8, 0, 0.4]}>
        <group ref={armTurret} position={[0, 0.7, 0]}>
          <SimReadyRoboticArm lowDetail={quality === 'low'} />
        </group>
        <mesh position={[1.85, 0.08, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.25, 0.16, 1.1]} />
          <meshStandardMaterial color="#8c5a2b" roughness={0.85} />
        </mesh>
        <mesh position={[1.85, 0.52, 0]} castShadow material={boxMat}>
          <boxGeometry args={[1.05, 0.72, 0.9]} />
        </mesh>
      </group>
    </group>
  );
}

/** WS4: Pallet Staging Zone Kiosk & Hit Target. */
function PalletStagingStation({ station }: { station: StationDef }) {
  return (
    <group position={[station.x, 0, station.z]}>
      <StationHitBox station={station} w={6.5} h={3.2} d={8.0} />
      <mesh position={[0, 0.75, 0]} castShadow>
        <boxGeometry args={[0.14, 1.5, 0.14]} />
        <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.4} />
      </mesh>
      <mesh position={[0, 1.55, 0]} rotation={[0, -Math.PI / 4, 0]} castShadow>
        <boxGeometry args={[0.62, 0.42, 0.06]} />
        <meshStandardMaterial color="#0b3d91" emissive="#0284c7" emissiveIntensity={0.75} />
      </mesh>
    </group>
  );
}

function ChargerAcrUnit({ x, z }: { x: number; z: number }) {
  const quality = useUI((s) => s.quality);
  const kit = useBlenderKitClone('models/kit/charger_acr.glb', [], quality !== 'low');
  return <group position={[x, 0, z]}>{kit && <primitive object={kit} />}</group>;
}

function ChargerAmrUnit({ x, z }: { x: number; z: number }) {
  const quality = useUI((s) => s.quality);
  const kit = useBlenderKitClone('models/kit/charger_amr.glb', [], quality !== 'low');
  return <group position={[x, 0, z]}>{kit && <primitive object={kit} />}</group>;
}

function Conveyor({ points }: { points: Array<[number, number]> }) {
  const parcels = useRef<THREE.Group>(null);
  const simSpeed = useUI((s) => s.simSpeed);
  const beltMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.65, metalness: 0.25 }),
    [],
  );
  const railMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.45, metalness: 0.5 }),
    [],
  );
  const cardboardTex = useMemo(() => makeCardboardTexture(), []);
  const cardboardMat = useMemo(
    () => new THREE.MeshStandardMaterial({ map: cardboardTex, roughness: 0.84 }),
    [cardboardTex],
  );
  const toteMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#1d5bbf', roughness: 0.55, metalness: 0.06 }),
    [],
  );

  const segments = useMemo(() => {
    const out: Array<{ x: number; z: number; len: number; angle: number }> = [];
    for (let i = 0; i < points.length; i++) {
      const [ax, az] = points[i];
      const [bx, bz] = points[(i + 1) % points.length];
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz);
      out.push({ x: (ax + bx) / 2, z: (az + bz) / 2, len, angle: Math.atan2(dx, dz) });
    }
    return out;
  }, [points]);

  const progress = useRef(0);
  useFrame((_, dt) => {
    const g = parcels.current;
    if (!g) return;
    const boost = performance.now() < sim.waveUntil ? PEAK_WAVE_BOOST : 1.0;
    progress.current = (progress.current + dt * 0.032 * simSpeed * boost) % 1;
    g.children.forEach((child, i) => {
      const u = (progress.current + i / g.children.length) % 1;
      const p = sampleLoop(points, u);
      child.position.set(p.x, 1.07, p.z);
      child.rotation.y = p.angle;
    });
  });

  return (
    <group>
      {segments.map((s, i) => (
        <group key={i}>
          <mesh position={[s.x, 0.85, s.z]} rotation={[0, s.angle, 0]} castShadow receiveShadow material={beltMat}>
            <boxGeometry args={[0.92, 0.14, s.len]} />
          </mesh>
          <mesh position={[s.x, 0.42, s.z]} rotation={[0, s.angle, 0]} material={railMat}>
            <boxGeometry args={[0.72, 0.82, 0.12]} />
          </mesh>
        </group>
      ))}
      <group ref={parcels}>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} castShadow material={i % 2 === 0 ? toteMat : cardboardMat}>
            {/* Unified 600 × 400 × 300 mm (0.60 × 0.30 × 0.40 m) container envelope */}
            <boxGeometry args={[0.60, 0.30, 0.40]} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

export function Stations() {
  return (
    <group>
      {STATIONS.map((s) =>
        s.kind === 'loader' ? (
          <LoaderStation key={s.id} station={s} />
        ) : s.kind === 'u-pick' ? (
          <UPickingStation key={s.id} station={s} />
        ) : s.kind === 'loop-out' ? (
          <OutboundLoopStation key={s.id} station={s} />
        ) : (
          <PalletStagingStation key={s.id} station={s} />
        ),
      )}

      {CONVEYORS.map((c) => (
        <Conveyor key={c.id} points={c.points} />
      ))}

      {CHARGERS.map((c) => (
        <ChargerAmrUnit key={c.id} x={c.x} z={c.z} />
      ))}

      {ACR_CHARGERS.map((c) => (
        <ChargerAcrUnit key={c.id} x={c.x} z={c.z} />
      ))}
    </group>
  );
}
