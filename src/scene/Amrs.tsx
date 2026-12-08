import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getRobot, sim, type RobotMode } from '../sim/engine';
import { useUI } from '../sim/store';
import { SimReadyForkliftBody, SimReadyProp, useBlenderKitClone } from './SimReadyModels';
import { makeCardboardTexture } from './textures';

const MODE_COLOR: Record<RobotMode, string> = {
  route: '#16a34a',
  toCharger: '#d97706',
  charging: '#2563eb',
  toRoute: '#d97706',
};

/**
 * 9.6 m Twin-Mast 6-Tray Telescopic CTU/ACR.
 * Uses the sculpted industrial `models/robots/ctu_acr.glb` on Med/High and
 * lightweight parametric `models/kit/acr_robot_9m6.glb` on Low tier.
 */
function AcrUnit({ id }: { id: string }) {
  const group = useRef<THREE.Group>(null);
  const quality = useUI((s) => s.quality);
  const select = useUI((s) => s.select);
  const selectedId = useUI((s) => (s.selection?.type === 'robot' ? s.selection.id : null));
  const isSelected = selectedId === id;

  const modelFile = quality === 'low' ? 'models/kit/acr_robot_9m6.glb' : 'models/robots/ctu_acr.glb';
  const kit = useBlenderKitClone(modelFile, ['ACR_Beacon'], quality !== 'low');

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

  useFrame(() => {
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
    if (rig.lidar) rig.lidar.rotation.y = sim.simClockSec * 3.2;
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
        userData={{ robotHitbox: true }}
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
 * Low-Profile Under-Rack Latent Shuttle AMR (`models/robots/latent_amr.glb` on Med/High,
 * `models/kit/k50_amr.glb` on Low), gliding directly underneath the 0.90 m raised bottom rack shelves.
 */
function AmrUnit({ id }: { id: string }) {
  const group = useRef<THREE.Group>(null);
  const podMount = useRef<THREE.Group>(null);
  const quality = useUI((s) => s.quality);
  const select = useUI((s) => s.select);
  const selectedId = useUI((s) => (s.selection?.type === 'robot' ? s.selection.id : null));
  const isSelected = selectedId === id;
  const lowDetail = quality === 'low';
  const carriesMobilePod = id === 'AMR-03' || id === 'AMR-04';

  const modelFile = lowDetail ? 'models/kit/k50_amr.glb' : 'models/robots/latent_amr.glb';
  const kit = useBlenderKitClone(modelFile, ['K50_Status_LED'], !lowDetail);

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
    // r.pos.y is 0 on the loop and 0.102 m while parked on the inductive
    // charger coil (engine.ts: AMR_CHARGER_COIL_TOP_M) — use it, not a
    // hardcoded 0, so the AMR sits on the coil instead of sinking into it.
    g.position.set(r.pos.x, r.pos.y, r.pos.z);
    g.rotation.y = r.heading;

    if (podMount.current) {
      podMount.current.position.y = r.liftY;
      podMount.current.visible = carriesMobilePod && r.carriedTotes > 0 && !lowDetail;
    }

    if (!rig) return;
    if (rig.deck) rig.deck.position.y = r.liftY;
    if (rig.tote) rig.tote.visible = r.carriedTotes > 0 && (!carriesMobilePod || lowDetail);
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
        userData={{ robotHitbox: true }}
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

      {/* Compact mobile tote rack carried by AMR-03 / AMR-04 on Med/High.
          Height 0.52 m: pod top while carrying (liftY 0.27 + mount offset
          0.04 + 0.52 = 0.83 m) clears the 0.90 m beam bottom (0.8575 m) when
          the AMR passes under a rack row; 0.58 m clipped it by ~0.03 m.
          The mount y is driven every frame by r.liftY (engine tickAmr:
          0.27 carrying, 0.23 empty); the 0.26 below is only the
          pre-first-tick initial, matching the spawn liftY — it never sets
          the pod top while the pod is visible. */}
      <group ref={podMount} position={[0, 0.26, 0]}>
        <SimReadyProp
          file="models/simready/mobile_tote_pod.glb"
          targetHeight={0.52}
          position={[0, 0.04, 0]}
          lowDetail={lowDetail}
        />
      </group>
    </group>
  );
}

/**
 * Autonomous Forklift AGV:
 *  - FLT-01 uses the sculpted unmanned Stacker Forklift AGV (`models/robots/forklift_agv.glb`)
 *  - FLT-02 uses the NVIDIA SimReady Counterbalance Forklift (`models/simready/forklift.glb`)
 */
function ForkliftUnit({ id }: { id: string }) {
  const group = useRef<THREE.Group>(null);
  const forks = useRef<THREE.Group>(null);
  const palletLoad = useRef<THREE.Group>(null);
  const quality = useUI((s) => s.quality);
  const select = useUI((s) => s.select);
  const selectedId = useUI((s) => (s.selection?.type === 'robot' ? s.selection.id : null));
  const isSelected = selectedId === id;
  const lowDetail = quality === 'low';
  const useStackerAgv = id === 'FLT-01' && !lowDetail;

  const agvKit = useBlenderKitClone(
    'models/robots/forklift_agv.glb',
    [],
    !lowDetail,
  );
  const agvForksNode = useMemo(() => agvKit?.getObjectByName('AGV_Forks') ?? null, [agvKit]);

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
    if (agvForksNode && useStackerAgv) agvForksNode.position.y = Math.max(0.08, r.liftY);
    if (forks.current) forks.current.position.y = r.liftY;
    if (palletLoad.current) palletLoad.current.visible = r.carriedTotes > 0;
  });

  return (
    <group ref={group}>
      <mesh
        position={[0, 1.25, 0]}
        userData={{ robotHitbox: true }}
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

      {useStackerAgv && agvKit ? (
        <primitive object={agvKit} />
      ) : (
        <SimReadyForkliftBody lowDetail={lowDetail} />
      )}

      <group ref={forks} position={[0, 0.2, useStackerAgv ? 0.82 : 1.05]}>
        <group ref={palletLoad} position={[0, 0.05, 0.14]}>
          {!lowDetail ? (
            <SimReadyProp
              file="models/simready/pallet_boxes_loaded.glb"
              targetHeight={0.88}
              lowDetail={lowDetail}
            />
          ) : (
            <>
              <mesh position={[0, 0.06, 0]} castShadow>
                <boxGeometry args={[1.18, 0.12, 1.02]} />
                <meshStandardMaterial color="#8c5a2b" roughness={0.85} />
              </mesh>
              <mesh position={[0, 0.56, 0]} castShadow material={boxMat}>
                <boxGeometry args={[1.08, 0.88, 0.92]} />
              </mesh>
            </>
          )}
        </group>
      </group>
    </group>
  );
}

/**
 * Autonomous 4-Way Pallet Shuttle (`models/robots/four_way_shuttle.glb`) operating
 * along orthogonal X & Z guide rails inside Block C across all 4 high-density pallet levels.
 */
function ShuttleUnit({ id }: { id: string }) {
  const group = useRef<THREE.Group>(null);
  const palletLoad = useRef<THREE.Group>(null);
  const quality = useUI((s) => s.quality);
  const select = useUI((s) => s.select);
  const selectedId = useUI((s) => (s.selection?.type === 'robot' ? s.selection.id : null));
  const isSelected = selectedId === id;
  const lowDetail = quality === 'low';

  const kit = useBlenderKitClone(
    'models/robots/four_way_shuttle.glb',
    ['Shuttle_Status_LED'],
    !lowDetail,
  );
  const rig = useMemo(() => {
    if (!kit) return null;
    return {
      deck: kit.getObjectByName('Shuttle_Lift_Deck') ?? null,
      led: (kit.getObjectByName('Shuttle_Status_LED') as THREE.Mesh | undefined) ?? null,
    };
  }, [kit]);

  useFrame(() => {
    const r = getRobot(id);
    const g = group.current;
    if (!r || !g) return;
    g.position.set(r.pos.x, r.shuttleY, r.pos.z);
    g.rotation.y = r.heading;

    if (palletLoad.current) {
      palletLoad.current.position.y = r.liftY + 0.06;
      palletLoad.current.visible = r.carriedTotes > 0;
    }
    if (!rig) return;
    if (rig.deck) rig.deck.position.y = r.liftY;
    if (rig.led && (rig.led.material as THREE.MeshStandardMaterial).color) {
      const mat = rig.led.material as THREE.MeshStandardMaterial;
      const col = r.carriedTotes > 0 ? '#06b6d4' : MODE_COLOR[r.mode];
      mat.color.set(col);
      mat.emissive.set(col);
    }
  });

  return (
    <group ref={group}>
      <mesh
        position={[0, 0.5, 0]}
        userData={{ robotHitbox: true }}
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
        <boxGeometry args={[1.6, 1.2, 1.8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {isSelected && (
        <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.85, 1.05, 24]} />
          <meshBasicMaterial color="#06b6d4" side={THREE.DoubleSide} />
        </mesh>
      )}

      {kit && <primitive object={kit} />}

      <group ref={palletLoad} position={[0, 0.22, 0]}>
        {!lowDetail ? (
          <SimReadyProp
            file="models/simready/pallet_wrapped.glb"
            targetHeight={0.68}
            lowDetail={lowDetail}
          />
        ) : (
          <mesh position={[0, 0.35, 0]}>
            <boxGeometry args={[1.05, 0.65, 0.95]} />
            <meshStandardMaterial color="#1d5bbf" roughness={0.65} />
          </mesh>
        )}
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
        ) : r.kind === 'forklift' ? (
          <ForkliftUnit key={r.id} id={r.id} />
        ) : (
          <ShuttleUnit key={r.id} id={r.id} />
        ),
      )}
    </group>
  );
}
