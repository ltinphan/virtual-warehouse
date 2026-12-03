import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CHARGERS, CONVEYORS, STATIONS } from '../sim/layout';
import { useUI } from '../sim/store';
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
  let d = ((u % 1) + 1) % 1 * total;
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

function Station({ id, x, z }: { id: string; x: number; z: number }) {
  const screen = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#0b3d91', emissive: '#1d6ff2', emissiveIntensity: 0.7 }),
    [],
  );
  const cardboardTex = useMemo(() => makeCardboardTexture(), []);
  const cardboard = useMemo(
    () => new THREE.MeshStandardMaterial({ map: cardboardTex, roughness: 0.85 }),
    [cardboardTex],
  );
  const select = useUI((s) => s.select);
  return (
    <group position={[x, 0, z]}>
      {/* invisible hit box — clicking the station opens its side panel */}
      <mesh
        position={[0, 1, 0]}
        onClick={(e) => {
          e.stopPropagation();
          select({ type: 'station', id });
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'auto';
        }}
      >
        <boxGeometry args={[3.6, 2.2, 2.4]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {/* bench */}
      <mesh position={[0, 0.95, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.6, 0.12, 1.2]} />
        <meshStandardMaterial color="#9aa5b1" roughness={0.6} metalness={0.3} />
      </mesh>
      {[
        [-1.2, -0.5],
        [1.2, -0.5],
        [-1.2, 0.5],
        [1.2, 0.5],
      ].map(([dx, dz], i) => (
        <mesh key={i} position={[dx, 0.45, dz]} castShadow>
          <boxGeometry args={[0.1, 0.9, 0.1]} />
          <meshStandardMaterial color="#6b7280" roughness={0.6} metalness={0.4} />
        </mesh>
      ))}
      {/* monitor */}
      <mesh position={[0.7, 1.5, -0.3]} castShadow>
        <boxGeometry args={[0.7, 0.45, 0.06]} />
        <meshStandardMaterial color="#1f2937" roughness={0.5} />
      </mesh>
      <mesh position={[0.7, 1.5, -0.26]} material={screen}>
        <planeGeometry args={[0.62, 0.37]} />
      </mesh>
      {/* parcels on the bench */}
      <mesh position={[-0.6, 1.2, 0.1]} castShadow material={cardboard}>
        <boxGeometry args={[0.45, 0.35, 0.4]} />
      </mesh>
      <mesh position={[-0.1, 1.15, -0.15]} castShadow material={cardboard}>
        <boxGeometry args={[0.35, 0.25, 0.3]} />
      </mesh>
      <group position={[0, -0.02, 0]}>
        <mesh position={[0, 0.02, 0]}>
          <boxGeometry args={[3.4, 0.04, 2.0]} />
          <meshStandardMaterial color="#d9a514" roughness={0.8} />
        </mesh>
      </group>
    </group>
  );
}

function Conveyor({ points }: { points: Array<[number, number]> }) {
  const parcels = useRef<THREE.Group>(null);
  const beltMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#374151', roughness: 0.7, metalness: 0.2 }),
    [],
  );
  const legMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#6b7280', roughness: 0.6, metalness: 0.4 }),
    [],
  );
  const cardboardTex = useMemo(() => makeCardboardTexture(), []);
  const cardboard = useMemo(
    () => new THREE.MeshStandardMaterial({ map: cardboardTex, roughness: 0.85 }),
    [cardboardTex],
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

  useFrame(({ clock }) => {
    const g = parcels.current;
    if (!g) return;
    const t = clock.elapsedTime;
    g.children.forEach((child, i) => {
      const u = (t * 0.02 + i / g.children.length) % 1;
      const p = sampleLoop(points, u);
      child.position.set(p.x, 1.05, p.z);
      child.rotation.y = p.angle;
    });
  });

  return (
    <group>
      {segments.map((s, i) => (
        <group key={i}>
          <mesh position={[s.x, 0.85, s.z]} rotation={[0, s.angle, 0]} castShadow receiveShadow material={beltMat}>
            <boxGeometry args={[0.9, 0.15, s.len]} />
          </mesh>
          <mesh position={[s.x, 0.4, s.z]} rotation={[0, s.angle, 0]} material={legMat}>
            <boxGeometry args={[0.7, 0.8, 0.12]} />
          </mesh>
        </group>
      ))}
      <group ref={parcels}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} castShadow material={cardboard}>
            <boxGeometry args={[0.5, 0.35, 0.45]} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

export function Stations() {
  return (
    <group>
      {STATIONS.map((s) => (
        <Station key={s.id} id={s.id} x={s.x} z={s.z} />
      ))}
      {CONVEYORS.map((c) => (
        <Conveyor key={c.id} points={c.points} />
      ))}
      {CHARGERS.map((c) => (
        <group key={c.id} position={[c.x, 0, c.z]}>
          <mesh position={[0, 0.06, 0]} receiveShadow>
            <boxGeometry args={[2.4, 0.12, 1.8]} />
            <meshStandardMaterial color="#1f2937" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.13, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[2.0, 1.4]} />
            <meshStandardMaterial color="#16a34a" emissive="#16a34a" emissiveIntensity={0.55} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
