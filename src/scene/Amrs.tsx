import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getRobot, sim, type RobotMode } from '../sim/engine';
import { useUI } from '../sim/store';

const MODE_COLOR: Record<RobotMode, string> = {
  route: '#16a34a',
  toCharger: '#d97706',
  charging: '#2563eb',
  toRoute: '#d97706',
};

function Amr({ id }: { id: string }) {
  const group = useRef<THREE.Group>(null);
  const lidar = useRef<THREE.Mesh>(null);
  const light = useRef<THREE.Mesh>(null);
  const select = useUI((s) => s.select);

  useFrame(({ clock }) => {
    const r = getRobot(id);
    const g = group.current;
    if (!r || !g) return;
    g.position.set(r.pos.x, 0, r.pos.z);
    g.rotation.y = r.heading;
    if (lidar.current) lidar.current.rotation.y = clock.elapsedTime * 2;
    if (light.current) {
      (light.current.material as THREE.MeshStandardMaterial).color.set(MODE_COLOR[r.mode]);
      (light.current.material as THREE.MeshStandardMaterial).emissive.set(MODE_COLOR[r.mode]);
    }
  });

  return (
    <group
      ref={group}
    >
      {/* invisible hit box (2.2 × 1.8 × 2.6 m) — much larger than the robot
          body, so the robot is easy to click even while moving */}
      <mesh
        position={[0, 0.9, 0]}
        onClick={(e) => {
          e.stopPropagation();
          select({ type: 'robot', id });
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'auto';
        }}
      >
        <boxGeometry args={[2.2, 1.8, 2.6]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {/* body */}
      <mesh position={[0, 0.28, 0]} castShadow>
        <boxGeometry args={[0.95, 0.3, 1.3]} />
        <meshStandardMaterial color="#23272e" roughness={0.5} metalness={0.3} />
      </mesh>
      {/* top plate */}
      <mesh position={[0, 0.48, 0]} castShadow>
        <boxGeometry args={[0.8, 0.12, 1.1]} />
        <meshStandardMaterial color="#3a4048" roughness={0.5} metalness={0.3} />
      </mesh>
      {/* lidar puck */}
      <mesh ref={lidar} position={[0, 0.6, -0.2]} castShadow>
        <cylinderGeometry args={[0.09, 0.11, 0.12, 20]} />
        <meshStandardMaterial color="#111827" roughness={0.4} metalness={0.5} />
      </mesh>
      {/* status light */}
      <mesh ref={light} position={[0, 0.56, 0.45]}>
        <boxGeometry args={[0.16, 0.06, 0.06]} />
        <meshStandardMaterial color="#16a34a" emissive="#16a34a" emissiveIntensity={1.2} />
      </mesh>
      {/* wheels */}
      {[
        [-0.48, 0.4],
        [0.48, 0.4],
        [-0.48, -0.4],
        [0.48, -0.4],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.14, z]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.14, 0.14, 0.08, 14]} />
          <meshStandardMaterial color="#111827" roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

export function Amrs() {
  return (
    <group>
      {sim.robots.map((r) => (
        <Amr key={r.id} id={r.id} />
      ))}
    </group>
  );
}
