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
  const beacon = useRef<THREE.Mesh>(null);
  const light = useRef<THREE.Mesh>(null);
  const select = useUI((s) => s.select);

  useFrame(({ clock }) => {
    const r = getRobot(id);
    const g = group.current;
    if (!r || !g) return;
    g.position.set(r.pos.x, 0, r.pos.z);
    g.rotation.y = r.heading;
    if (lidar.current) lidar.current.rotation.y = clock.elapsedTime * 2;
    if (beacon.current) {
      // Amber beacon pulses while the robot is moving.
      const m = beacon.current.material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = r.speed > 0.05 ? 1.2 + Math.sin(clock.elapsedTime * 6) * 0.9 : 0.4;
    }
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
      {/* front bumper + safety-yellow stripe */}
      <mesh position={[0, 0.22, 0.68]} castShadow>
        <boxGeometry args={[0.9, 0.16, 0.08]} />
        <meshStandardMaterial color="#15181d" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.33, 0.66]}>
        <boxGeometry args={[0.9, 0.05, 0.02]} />
        <meshStandardMaterial color="#d9a514" roughness={0.6} emissive="#d9a514" emissiveIntensity={0.25} />
      </mesh>
      {/* top plate */}
      <mesh position={[0, 0.48, 0]} castShadow>
        <boxGeometry args={[0.8, 0.12, 1.1]} />
        <meshStandardMaterial color="#3a4048" roughness={0.5} metalness={0.3} />
      </mesh>
      {/* lidar mast + spinning turret with emissive ring */}
      <mesh position={[0, 0.62, -0.2]} castShadow>
        <cylinderGeometry args={[0.03, 0.04, 0.14, 10]} />
        <meshStandardMaterial color="#111827" roughness={0.5} metalness={0.5} />
      </mesh>
      <mesh ref={lidar} position={[0, 0.74, -0.2]} castShadow>
        <cylinderGeometry args={[0.09, 0.11, 0.12, 20]} />
        <meshStandardMaterial color="#111827" roughness={0.4} metalness={0.5} />
      </mesh>
      <mesh position={[0, 0.72, -0.2]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.1, 0.012, 8, 24]} />
        <meshStandardMaterial color="#0ea5e9" emissive="#0ea5e9" emissiveIntensity={1.4} />
      </mesh>
      {/* amber beacon on the rear */}
      <mesh ref={beacon} position={[0, 0.6, 0.45]}>
        <boxGeometry args={[0.1, 0.07, 0.07]} />
        <meshStandardMaterial color="#d97706" emissive="#f59e0b" emissiveIntensity={1.2} />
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
