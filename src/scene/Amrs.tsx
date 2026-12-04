import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getRobot, sim, type RobotMode } from '../sim/engine';
import { useUI } from '../sim/store';
import { SimReadyForkliftBody, useBlenderKitClone } from './SimReadyModels';
import { makeCardboardTexture } from './textures';

const MODE_COLOR: Record<RobotMode, string> = {
  route: '#16a34a',
  toCharger: '#d97706',
  charging: '#2563eb',
  toRoute: '#d97706',
};

/**
 * 9.6 m Twin-Mast 6-Tray Telescopic ACR loaded from `public/models/kit/acr_robot_9m6.glb`
 * (authored in Blender 4.x from the parametric CAD spec) with live joint actuation.
 */
function AcrUnit({ id }: { id: string }) {
  const group = useRef<THREE.Group>(null);
  const quality = useUI((s) => s.quality);
  const select = useUI((s) => s.select);
  const selectedId = useUI((s) => (s.selection?.type === 'robot' ? s.selection.id : null));
  const isSelected = selectedId === id;

  const kit = useBlenderKitClone('models/kit/acr_robot_9m6.glb', ['ACR_Beacon'], quality !== 'low');

  const rig = useMemo(() => {
    if (!kit) return null;
    return {
      carriage: kit.getObjectByName('ACR_Lift_Carriage') ?? null,
      stage1: kit.getObjectByName('ACR_Fork_Stage1') ?? null,
      stage2: kit.getObjectByName('ACR_Fork_Stage2') ?? null,
      carriageTote: kit.getObjectByName('ACR_Carriage_Tote') ?? null,
      lidar: kit.getObjectByName('ACR_Lidar') ?? null,
      beacon: (kit.getObjectByName('ACR_Beacon') as THREE.Mesh | undefined) ?? null,
      trays: [0, 1, 2, 3, 4, 5].map((i) => kit.getObjectByName(`ACR_Tray_Tote_${i}`) ?? null),
    };
  }, [kit]);

  useFrame(({ clock }) => {
    const r = getRobot(id);
    const g = group.current;
    if (!r || !g) return;
    g.position.set(r.pos.x, 0, r.pos.z);
    g.rotation.y = r.heading;

    if (!rig) return;
    if (rig.carriage) rig.carriage.position.y = r.liftY;
    // `r.forkExtend` is the signed metric reach to the target rack row center (e.g. +-1.70 m);
    // Stage 1 (48%) + Stage 2 (52%) sum to 100% of `r.forkExtend` while maintaining rail overlap.
    if (rig.stage1) rig.stage1.position.x = r.forkExtend * 0.48;
    if (rig.stage2) rig.stage2.position.x = r.forkExtend * 0.52;
    if (rig.carriageTote) rig.carriageTote.visible = r.carriageHasTote;
    for (let i = 0; i < 6; i++) {
      const t = rig.trays[i];
      if (t) t.visible = i < r.carriedTotes;
    }
    if (rig.lidar) rig.lidar.rotation.y = clock.elapsedTime * 3.2;
    if (rig.beacon && (rig.beacon.material as THREE.MeshStandardMaterial).color) {
      const mat = rig.beacon.material as THREE.MeshStandardMaterial;
      const col = r.forkExtend !== 0 ? '#06b6d4' : MODE_COLOR[r.mode];
      mat.color.set(col);
      mat.emissive.set(col);
    }
  });

  return (
    <group ref={group}>
      <mesh
        position={[0, 4.8, 0]}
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
        <boxGeometry args={[2.2, 9.6, 2.4]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {isSelected && (
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.05, 1.28, 28]} />
          <meshBasicMaterial color="#0284c7" side={THREE.DoubleSide} />
        </mesh>
      )}

      {kit && <primitive object={kit} />}
    </group>
  );
}

/**
 * Low-Profile Under-Rack K50 Shuttle AMR loaded from `public/models/kit/k50_amr.glb`,
 * gliding directly underneath the 0.90 m raised bottom rack shelves.
 */
function AmrUnit({ id }: { id: string }) {
  const group = useRef<THREE.Group>(null);
  const quality = useUI((s) => s.quality);
  const select = useUI((s) => s.select);
  const selectedId = useUI((s) => (s.selection?.type === 'robot' ? s.selection.id : null));
  const isSelected = selectedId === id;

  const kit = useBlenderKitClone('models/kit/k50_amr.glb', ['K50_Status_LED'], quality !== 'low');

  const rig = useMemo(() => {
    if (!kit) return null;
    return {
      deck: kit.getObjectByName('K50_Lift_Deck') ?? null,
      tote: kit.getObjectByName('K50_Carried_Tote') ?? null,
      led: (kit.getObjectByName('K50_Status_LED') as THREE.Mesh | undefined) ?? null,
    };
  }, [kit]);

  useFrame(() => {
    const r = getRobot(id);
    const g = group.current;
    if (!r || !g) return;
    g.position.set(r.pos.x, 0, r.pos.z);
    g.rotation.y = r.heading;

    if (!rig) return;
    if (rig.deck) rig.deck.position.y = r.liftY;
    if (rig.tote) rig.tote.visible = r.carriedTotes > 0;
    if (rig.led && (rig.led.material as THREE.MeshStandardMaterial).color) {
      const mat = rig.led.material as THREE.MeshStandardMaterial;
      mat.color.set(MODE_COLOR[r.mode]);
      mat.emissive.set(MODE_COLOR[r.mode]);
    }
  });

  return (
    <group ref={group}>
      <mesh
        position={[0, 0.75, 0]}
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
        <boxGeometry args={[2.0, 1.5, 2.2]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {isSelected && (
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.8, 1.0, 24]} />
          <meshBasicMaterial color="#16a34a" side={THREE.DoubleSide} />
        </mesh>
      )}

      {kit && <primitive object={kit} />}
    </group>
  );
}

/** Autonomous Counterbalance Forklift powered by NVIDIA SimReady forklift.glb + textured pallet load. */
function ForkliftUnit({ id }: { id: string }) {
  const group = useRef<THREE.Group>(null);
  const forks = useRef<THREE.Group>(null);
  const palletLoad = useRef<THREE.Group>(null);
  const quality = useUI((s) => s.quality);
  const select = useUI((s) => s.select);
  const selectedId = useUI((s) => (s.selection?.type === 'robot' ? s.selection.id : null));
  const isSelected = selectedId === id;
  const cardboardTex = useMemo(() => makeCardboardTexture(), []);
  const boxMat = useMemo(
    () => new THREE.MeshStandardMaterial({ map: cardboardTex, roughness: 0.82 }),
    [cardboardTex],
  );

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

      <group ref={forks} position={[0, 0.2, 1.05]}>
        <group ref={palletLoad} position={[0, 0.05, 0.18]}>
          <mesh position={[0, 0.06, 0]} castShadow>
            <boxGeometry args={[1.18, 0.12, 1.02]} />
            <meshStandardMaterial color="#8c5a2b" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.56, 0]} castShadow material={boxMat}>
            <boxGeometry args={[1.08, 0.88, 0.92]} />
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
