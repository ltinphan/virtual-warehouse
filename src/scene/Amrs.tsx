import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getRobot, sim, type RobotMode } from '../sim/engine';
import { useUI } from '../sim/store';
import { SimReadyAmrBody, SimReadyForkliftBody } from './SimReadyModels';

const MODE_COLOR: Record<RobotMode, string> = {
  route: '#16a34a',
  toCharger: '#d97706',
  charging: '#2563eb',
  toRoute: '#d97706',
};

const TOTE_TINTS = ['#2563eb', '#0284c7', '#b07a3e', '#1e40af'];

/** Tall 8.2 m Telescopic Case-Handling Robot (ACR) with animated lift carriage, fork, and 4 buffer trays. */
function AcrUnit({ id }: { id: string }) {
  const group = useRef<THREE.Group>(null);
  const carriage = useRef<THREE.Group>(null);
  const fork = useRef<THREE.Group>(null);
  const carriageTote = useRef<THREE.Mesh>(null);
  const trayTotes = useRef<Array<THREE.Mesh | null>>([]);
  const lidar = useRef<THREE.Mesh>(null);
  const beacon = useRef<THREE.Mesh>(null);
  const select = useUI((s) => s.select);
  const selectedId = useUI((s) => (s.selection?.type === 'robot' ? s.selection.id : null));
  const isSelected = selectedId === id;

  useFrame(({ clock }) => {
    const r = getRobot(id);
    const g = group.current;
    if (!r || !g) return;
    g.position.set(r.pos.x, 0, r.pos.z);
    g.rotation.y = r.heading;

    if (carriage.current) {
      carriage.current.position.y = r.liftY;
    }
    if (fork.current) {
      fork.current.position.x = r.forkExtend * 1.12;
    }
    if (carriageTote.current) {
      carriageTote.current.visible = r.carriageHasTote;
      carriageTote.current.position.x = r.forkExtend * 1.12;
    }
    for (let i = 0; i < 4; i++) {
      const m = trayTotes.current[i];
      if (m) m.visible = i < r.carriedTotes;
    }
    if (lidar.current) lidar.current.rotation.y = clock.elapsedTime * 3;
    if (beacon.current) {
      const mat = beacon.current.material as THREE.MeshStandardMaterial;
      const col = r.forkExtend !== 0 ? '#06b6d4' : MODE_COLOR[r.mode];
      mat.color.set(col);
      mat.emissive.set(col);
    }
  });

  return (
    <group ref={group}>
      {/* Generous invisible hit box covering full mast height for effortless clicking */}
      <mesh
        position={[0, 4.1, 0]}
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
        <boxGeometry args={[2.2, 8.2, 2.4]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Selection floor ring */}
      {isSelected && (
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.05, 1.28, 28]} />
          <meshBasicMaterial color="#0284c7" side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Drive chassis */}
      <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.06, 0.34, 1.48]} />
        <meshStandardMaterial color="#1e293b" roughness={0.45} metalness={0.38} />
      </mesh>
      {/* Side cowling accent */}
      <mesh position={[0, 0.32, 0]} castShadow>
        <boxGeometry args={[1.1, 0.12, 1.16]} />
        <meshStandardMaterial color="#0b3d91" roughness={0.4} metalness={0.3} />
      </mesh>
      {/* Yellow front/rear safety bumpers */}
      <mesh position={[0, 0.14, 0.75]}>
        <boxGeometry args={[1.04, 0.08, 0.06]} />
        <meshStandardMaterial color="#eab308" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.14, -0.75]}>
        <boxGeometry args={[1.04, 0.08, 0.06]} />
        <meshStandardMaterial color="#eab308" roughness={0.6} />
      </mesh>

      {/* Twin 8.1 m vertical telescopic masts (high-contrast industrial cyan-silver) */}
      <mesh position={[-0.44, 4.2, 0.22]} castShadow>
        <boxGeometry args={[0.13, 7.9, 0.15]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.3} metalness={0.6} />
      </mesh>
      <mesh position={[0.44, 4.2, 0.22]} castShadow>
        <boxGeometry args={[0.13, 7.9, 0.15]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.3} metalness={0.6} />
      </mesh>
      {/* Top stabilizer crosshead + bright status beacon */}
      <mesh position={[0, 8.14, 0.22]} castShadow>
        <boxGeometry args={[1.06, 0.16, 0.28]} />
        <meshStandardMaterial color="#0284c7" roughness={0.35} metalness={0.35} />
      </mesh>
      <mesh ref={beacon} position={[0, 8.32, 0.22]}>
        <cylinderGeometry args={[0.09, 0.1, 0.18, 12]} />
        <meshStandardMaterial color="#16a34a" emissive="#16a34a" emissiveIntensity={1.6} />
      </mesh>

      {/* Rear 4-slot onboard tote buffer rack frame */}
      <mesh position={[-0.4, 2.0, -0.42]} castShadow>
        <boxGeometry args={[0.06, 3.2, 0.06]} />
        <meshStandardMaterial color="#475569" roughness={0.5} metalness={0.5} />
      </mesh>
      <mesh position={[0.4, 2.0, -0.42]} castShadow>
        <boxGeometry args={[0.06, 3.2, 0.06]} />
        <meshStandardMaterial color="#475569" roughness={0.5} metalness={0.5} />
      </mesh>
      {[0, 1, 2, 3].map((idx) => {
        const y = 0.86 + idx * 0.68;
        return (
          <group key={idx} position={[0, y, -0.28]}>
            <mesh>
              <boxGeometry args={[0.84, 0.05, 0.66]} />
              <meshStandardMaterial color="#334155" roughness={0.55} metalness={0.4} />
            </mesh>
            <mesh
              ref={(el) => {
                trayTotes.current[idx] = el;
              }}
              position={[0, 0.22, 0]}
              castShadow
            >
              <boxGeometry args={[0.72, 0.36, 0.58]} />
              <meshStandardMaterial color={TOTE_TINTS[idx]} roughness={0.65} />
            </mesh>
          </group>
        );
      })}

      {/* Animated Vertical Lift Carriage + Sideways Telescopic Picker Fork */}
      <group ref={carriage} position={[0, 1.2, 0.22]}>
        <mesh castShadow>
          <boxGeometry args={[0.98, 0.2, 0.62]} />
          <meshStandardMaterial color="#f59e0b" roughness={0.4} metalness={0.45} />
        </mesh>
        <group ref={fork}>
          <mesh position={[-0.22, 0.11, 0]} castShadow>
            <boxGeometry args={[0.92, 0.06, 0.09]} />
            <meshStandardMaterial color="#0f172a" roughness={0.4} metalness={0.55} />
          </mesh>
          <mesh position={[0.22, 0.11, 0]} castShadow>
            <boxGeometry args={[0.92, 0.06, 0.09]} />
            <meshStandardMaterial color="#0f172a" roughness={0.4} metalness={0.55} />
          </mesh>
        </group>
        <mesh ref={carriageTote} position={[0, 0.32, 0]} visible={false} castShadow>
          <boxGeometry args={[0.74, 0.38, 0.62]} />
          <meshStandardMaterial color="#0284c7" roughness={0.6} />
        </mesh>
      </group>

      {/* LiDAR puck */}
      <mesh ref={lidar} position={[0, 0.48, 0.62]}>
        <cylinderGeometry args={[0.07, 0.08, 0.1, 14]} />
        <meshStandardMaterial color="#0f172a" roughness={0.35} metalness={0.6} />
      </mesh>
    </group>
  );
}

/** Fast Floor Shuttle AMR powered by NVIDIA SimReady chassis + animated tote deck. */
function AmrUnit({ id }: { id: string }) {
  const group = useRef<THREE.Group>(null);
  const light = useRef<THREE.Mesh>(null);
  const tote = useRef<THREE.Mesh>(null);
  const quality = useUI((s) => s.quality);
  const select = useUI((s) => s.select);
  const selectedId = useUI((s) => (s.selection?.type === 'robot' ? s.selection.id : null));
  const isSelected = selectedId === id;

  useFrame(() => {
    const r = getRobot(id);
    const g = group.current;
    if (!r || !g) return;
    g.position.set(r.pos.x, 0, r.pos.z);
    g.rotation.y = r.heading;
    if (tote.current) tote.current.visible = r.carriedTotes > 0;
    if (light.current) {
      const mat = light.current.material as THREE.MeshStandardMaterial;
      mat.color.set(MODE_COLOR[r.mode]);
      mat.emissive.set(MODE_COLOR[r.mode]);
    }
  });

  return (
    <group ref={group}>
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

      {isSelected && (
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.85, 1.06, 24]} />
          <meshBasicMaterial color="#16a34a" side={THREE.DoubleSide} />
        </mesh>
      )}

      <SimReadyAmrBody lowDetail={quality === 'low'} />

      {/* Top transfer deck */}
      <mesh position={[0, 0.5, 0]} castShadow>
        <boxGeometry args={[0.82, 0.07, 0.96]} />
        <meshStandardMaterial color="#334155" roughness={0.45} metalness={0.4} />
      </mesh>
      {/* Status LED bar */}
      <mesh ref={light} position={[0, 0.44, 0.52]}>
        <boxGeometry args={[0.24, 0.06, 0.06]} />
        <meshStandardMaterial color="#16a34a" emissive="#16a34a" emissiveIntensity={1.3} />
      </mesh>
      {/* Carried ASRS tote */}
      <mesh ref={tote} position={[0, 0.74, 0]} castShadow>
        <boxGeometry args={[0.74, 0.4, 0.64]} />
        <meshStandardMaterial color="#1d4ed8" roughness={0.65} />
      </mesh>
    </group>
  );
}

/** Autonomous Counterbalance Forklift powered by NVIDIA SimReady forklift.glb + animated pallet load. */
function ForkliftUnit({ id }: { id: string }) {
  const group = useRef<THREE.Group>(null);
  const forks = useRef<THREE.Group>(null);
  const palletLoad = useRef<THREE.Group>(null);
  const quality = useUI((s) => s.quality);
  const select = useUI((s) => s.select);
  const selectedId = useUI((s) => (s.selection?.type === 'robot' ? s.selection.id : null));
  const isSelected = selectedId === id;

  useFrame(() => {
    const r = getRobot(id);
    const g = group.current;
    if (!r || !g) return;
    g.position.set(r.pos.x, 0, r.pos.z);
    g.rotation.y = r.heading;
    if (forks.current) forks.current.position.y = r.liftY;
    if (palletLoad.current) palletLoad.current.visible = r.carriedTotes > 0;
  });

  return (
    <group ref={group}>
      <mesh
        position={[0, 1.25, 0]}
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
        <boxGeometry args={[2.5, 2.5, 3.2]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {isSelected && (
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.3, 1.55, 28]} />
          <meshBasicMaterial color="#d97706" side={THREE.DoubleSide} />
        </mesh>
      )}

      <SimReadyForkliftBody lowDetail={quality === 'low'} />

      {/* Animated pallet load carried on the front forks */}
      <group ref={forks} position={[0, 0.2, 1.05]}>
        <group ref={palletLoad} position={[0, 0.05, 0.18]}>
          <mesh position={[0, 0.06, 0]} castShadow>
            <boxGeometry args={[1.18, 0.12, 1.02]} />
            <meshStandardMaterial color="#8c5a2b" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.56, 0]} castShadow>
            <boxGeometry args={[1.08, 0.88, 0.92]} />
            <meshStandardMaterial color="#c08a45" roughness={0.8} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

export function Amrs() {
  return (
    <group>
      {sim.robots.map((r) =>
        r.kind === 'acr' ? (
          <AcrUnit key={r.id} id={r.id} />
        ) : r.kind === 'amr' ? (
          <AmrUnit key={r.id} id={r.id} />
        ) : (
          <ForkliftUnit key={r.id} id={r.id} />
        ),
      )}
    </group>
  );
}
