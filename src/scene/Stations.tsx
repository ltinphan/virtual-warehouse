import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { sim } from '../sim/engine';
import { ACR_CHARGERS, CHARGERS, CONVEYORS, STATIONS, type Station as StationDef } from '../sim/layout';
import { useUI } from '../sim/store';
import { SimReadyRoboticArm } from './SimReadyModels';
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

function StationHitBox({ station, w = 5, h = 3.6, d = 4.2 }: { station: StationDef; w?: number; h?: number; d?: number }) {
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

/** WS1: Automated Multi-Tote Vertical Loader/Unloader Tower with Safety Fence. */
function LoaderStation({ station }: { station: StationDef }) {
  const elevatorRef = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (elevatorRef.current) {
      elevatorRef.current.position.y = 1.0 + Math.sin(clock.elapsedTime * 1.6) * 0.95 + 0.95;
    }
  });

  return (
    <group position={[station.x, 0, station.z]}>
      <StationHitBox station={station} w={6.2} h={4.6} d={4.6} />
      {/* Floor safety zone pad */}
      <mesh position={[0, 0.02, 0]}>
        <boxGeometry args={[5.8, 0.04, 4.0]} />
        <meshStandardMaterial color="#eab308" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.03, 0]}>
        <boxGeometry args={[5.4, 0.04, 3.6]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.9} />
      </mesh>

      {/* Automated Multi-Tote Vertical Loader Tower */}
      <mesh position={[-1.1, 2.1, -0.4]} castShadow>
        <boxGeometry args={[1.6, 4.2, 1.5]} />
        <meshStandardMaterial color="#0f172a" roughness={0.45} metalness={0.45} wireframe />
      </mesh>
      <mesh position={[-1.1, 4.25, -0.4]} castShadow>
        <boxGeometry args={[1.7, 0.18, 1.6]} />
        <meshStandardMaterial color="#0b3d91" roughness={0.4} metalness={0.35} />
      </mesh>
      <group ref={elevatorRef} position={[-1.1, 1.5, -0.4]}>
        {[0, 0.58].map((dy, idx) => (
          <mesh key={idx} position={[0, dy, 0]} castShadow>
            <boxGeometry args={[0.88, 0.38, 0.74]} />
            <meshStandardMaterial color={idx === 0 ? '#2563eb' : '#0284c7'} roughness={0.6} />
          </mesh>
        ))}
      </group>

      {/* Safety perimeter fence separating operator induction table and robot port */}
      {[-2.5, 2.5].map((fx, idx) => (
        <mesh key={idx} position={[fx, 0.85, 0]} castShadow>
          <boxGeometry args={[0.08, 1.7, 3.4]} />
          <meshStandardMaterial color="#eab308" roughness={0.5} metalness={0.3} />
        </mesh>
      ))}
      <mesh position={[1.3, 0.95, 0.6]} castShadow receiveShadow>
        <boxGeometry args={[2.2, 0.12, 1.1]} />
        <meshStandardMaterial color="#64748b" roughness={0.55} metalness={0.35} />
      </mesh>
      {/* Operator terminal screen */}
      <mesh position={[1.8, 1.55, 0.2]} castShadow>
        <boxGeometry args={[0.68, 0.44, 0.06]} />
        <meshStandardMaterial color="#0b3d91" emissive="#0284c7" emissiveIntensity={0.65} />
      </mesh>
    </group>
  );
}

/** WS3: Ergonomic U-Shaped Goods-to-Person Picking Station with Pick-to-Light Arch & Put-Wall. */
function UPickingStation({ station }: { station: StationDef }) {
  const lightBar = useRef<THREE.Mesh>(null);
  const cardboardTex = useMemo(() => makeCardboardTexture(), []);
  const cardboard = useMemo(
    () => new THREE.MeshStandardMaterial({ map: cardboardTex, roughness: 0.7 }),
    [cardboardTex],
  );
  const blueTote = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.7 }),
    [],
  );
  useFrame(({ clock }) => {
    if (lightBar.current) {
      const pulse = 0.7 + 0.5 * Math.sin(clock.elapsedTime * 3.5);
      (lightBar.current.material as THREE.MeshStandardMaterial).emissiveIntensity = pulse;
    }
  });

  return (
    <group position={[station.x, 0, station.z]}>
      <StationHitBox station={station} w={7.5} h={3.8} d={5.2} />
      {/* Ergonomic anti-fatigue floor mat */}
      <mesh position={[0, 0.02, 0]}>
        <boxGeometry args={[4.6, 0.04, 2.8]} />
        <meshStandardMaterial color="#1e293b" roughness={0.9} />
      </mesh>

      {/* Pick-to-Light Overhead Gantry Arch */}
      <mesh position={[-1.6, 1.45, -1.1]} castShadow>
        <boxGeometry args={[0.12, 2.9, 0.12]} />
        <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.45} />
      </mesh>
      <mesh position={[1.6, 1.45, -1.1]} castShadow>
        <boxGeometry args={[0.12, 2.9, 0.12]} />
        <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.45} />
      </mesh>
      <mesh position={[0, 2.85, -1.1]} castShadow>
        <boxGeometry args={[3.36, 0.16, 0.18]} />
        <meshStandardMaterial color="#0b3d91" roughness={0.4} metalness={0.35} />
      </mesh>
      <mesh ref={lightBar} position={[0, 2.74, -1.02]}>
        <boxGeometry args={[2.8, 0.07, 0.08]} />
        <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={1.0} />
      </mesh>

      {/* WES Touchscreen Terminal */}
      <mesh position={[0, 1.38, -0.7]} rotation={[-0.25, 0, 0]} castShadow>
        <boxGeometry args={[0.72, 0.46, 0.06]} />
        <meshStandardMaterial color="#0b3d91" emissive="#1d6ff2" emissiveIntensity={0.75} />
      </mesh>

      {/* 12-Cubby B2B/B2C Order Put-Wall behind operator */}
      <group position={[0, 0, 1.25]}>
        <mesh position={[0, 1.35, 0]} castShadow receiveShadow>
          <boxGeometry args={[3.8, 2.6, 0.7]} />
          <meshStandardMaterial color="#475569" roughness={0.55} metalness={0.35} />
        </mesh>
        {[-1.2, 0, 1.2].map((cx, i) =>
          [0.55, 1.25, 1.95].map((cy, j) => (
            <mesh
              key={`${i}-${j}`}
              position={[cx, cy, -0.05]}
              castShadow
              material={(i + j) % 2 === 0 ? blueTote : cardboard}
            >
              <boxGeometry args={[0.82, 0.42, 0.62]} />
            </mesh>
          )),
        )}
      </group>
    </group>
  );
}

/** WS2: Outbound Loop Conveyor Station with Vision Scanner Gantry & SimReady Robotic Arm Cell. */
function OutboundLoopStation({ station }: { station: StationDef }) {
  const armTurret = useRef<THREE.Group>(null);
  const quality = useUI((s) => s.quality);
  const cardboardTex = useMemo(() => makeCardboardTexture(), []);
  const cardboard = useMemo(
    () => new THREE.MeshStandardMaterial({ map: cardboardTex, roughness: 0.8 }),
    [cardboardTex],
  );
  useFrame(({ clock }) => {
    if (armTurret.current) {
      armTurret.current.rotation.y = Math.sin(clock.elapsedTime * 1.15) * 0.85;
    }
  });

  return (
    <group position={[station.x, 0, station.z]}>
      <StationHitBox station={station} w={8.5} h={3.8} d={5.2} />

      {/* Overhead Barcode / Vision Scanner Gantry across loop conveyor */}
      <group position={[-2.2, 0, -2.0]}>
        <mesh position={[-0.75, 1.35, 0]} castShadow>
          <boxGeometry args={[0.1, 2.7, 0.1]} />
          <meshStandardMaterial color="#1e293b" roughness={0.5} />
        </mesh>
        <mesh position={[0.75, 1.35, 0]} castShadow>
          <boxGeometry args={[0.1, 2.7, 0.1]} />
          <meshStandardMaterial color="#1e293b" roughness={0.5} />
        </mesh>
        <mesh position={[0, 2.65, 0]} castShadow>
          <boxGeometry args={[1.65, 0.22, 0.36]} />
          <meshStandardMaterial color="#0f172a" roughness={0.4} metalness={0.5} />
        </mesh>
        <mesh position={[0, 2.52, 0]}>
          <boxGeometry args={[1.3, 0.04, 0.12]} />
          <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={1.4} />
        </mesh>
      </group>

      {/* Automated Packing & Palletizing Cell with NVIDIA SimReady Industrial Robotic Arm */}
      <group position={[1.8, 0, 0.4]}>
        {/* Pedestal */}
        <mesh position={[0, 0.35, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.42, 0.52, 0.7, 18]} />
          <meshStandardMaterial color="#eab308" roughness={0.45} metalness={0.35} />
        </mesh>
        <group ref={armTurret} position={[0, 0.7, 0]}>
          <SimReadyRoboticArm lowDetail={quality === 'low'} />
        </group>
        {/* Outbound pallet receiving cartons from the robotic arm */}
        <mesh position={[1.85, 0.08, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.25, 0.16, 1.1]} />
          <meshStandardMaterial color="#8c5a2b" roughness={0.85} />
        </mesh>
        <mesh position={[1.85, 0.52, 0]} castShadow material={cardboard}>
          <boxGeometry args={[1.05, 0.72, 0.9]} />
        </mesh>
      </group>

      {/* Operator Packing Console */}
      <mesh position={[-2.2, 0.95, 0.6]} castShadow receiveShadow>
        <boxGeometry args={[2.4, 0.12, 1.1]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.55} metalness={0.3} />
      </mesh>
      <mesh position={[-1.6, 1.5, 0.3]} castShadow>
        <boxGeometry args={[0.68, 0.44, 0.06]} />
        <meshStandardMaterial color="#0b3d91" emissive="#1d6ff2" emissiveIntensity={0.7} />
      </mesh>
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
  const cardboard = useMemo(
    () => new THREE.MeshStandardMaterial({ map: cardboardTex, roughness: 0.72 }),
    [cardboardTex],
  );
  const blueTote = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.72 }),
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
    const boost = performance.now() < sim.waveUntil ? 1.5 : 1.0;
    progress.current = (progress.current + dt * 0.032 * simSpeed * boost) % 1;
    g.children.forEach((child, i) => {
      const u = (progress.current + i / g.children.length) % 1;
      const p = sampleLoop(points, u);
      child.position.set(p.x, 1.08, p.z);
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
          <mesh key={i} castShadow material={i % 2 === 0 ? blueTote : cardboard}>
            <boxGeometry args={[0.56, 0.34, 0.48]} />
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

      {/* Floor AMR Induction Charging Pads */}
      {CHARGERS.map((c) => (
        <group key={c.id} position={[c.x, 0, c.z]}>
          <mesh position={[0, 0.06, 0]} receiveShadow>
            <boxGeometry args={[2.4, 0.12, 1.8]} />
            <meshStandardMaterial color="#1f2937" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.13, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[2.0, 1.4]} />
            <meshStandardMaterial color="#16a34a" emissive="#16a34a" emissiveIntensity={0.6} />
          </mesh>
        </group>
      ))}

      {/* Upright Fast-Charging Towers for Tall ACRs */}
      {ACR_CHARGERS.map((c) => (
        <group key={c.id} position={[c.x, 0, c.z]}>
          <mesh position={[0, 1.15, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.9, 2.3, 0.8]} />
            <meshStandardMaterial color="#1e293b" roughness={0.45} metalness={0.4} />
          </mesh>
          <mesh position={[0, 1.75, 0.42]}>
            <boxGeometry args={[0.52, 0.18, 0.05]} />
            <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={0.95} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
