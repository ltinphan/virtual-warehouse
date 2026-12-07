import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { sim } from '../sim/engine';
import { ACR_CHARGERS, CHARGERS, CONVEYORS, STATIONS, type Station as StationDef } from '../sim/layout';
import { useUI } from '../sim/store';
import {
  SimReadyProp,
  SimReadyRoboticArm,
  WarehouseOperator,
  useBlenderKitClone,
} from './SimReadyModels';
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

/** WS1: Simultaneous 4-Tote Vertical Loader (`multi_tote_loader.glb`) + SimReady Roller Conveyors & Safety Fencing. */
function LoaderStation({ station }: { station: StationDef }) {
  const quality = useUI((s) => s.quality);
  const lowDetail = quality === 'low';
  const kit = useBlenderKitClone('models/kit/multi_tote_loader.glb', [], !lowDetail);
  const extractor = useMemo(() => kit?.getObjectByName('MTL_Extractor') ?? null, [kit]);

  // Driven by the wave-boosted sim clock so the extractor freezes while paused and scales with speed + Peak Wave.
  useFrame(() => {
    if (extractor) {
      // 4-tray carriage height span is 1.98 m (3*0.56 + 0.30); base y in [0.95, 2.25] keeps top <= 4.23 m (< 4.35 m cap)
      extractor.position.y = 0.95 + (Math.sin(sim.boostedClockSec * 1.5) * 0.5 + 0.5) * 1.3;
    }
  });

  return (
    <group position={[station.x, 0, station.z]}>
      <StationHitBox station={station} w={6.6} h={4.8} d={5.0} />
      {kit && <primitive object={kit} />}

      {/* SimReady powered roller conveyor outfeed, wire-mesh safety enclosure & HMI kiosk */}
      <SimReadyProp
        file="models/simready/conveyor_straight.glb"
        targetHeight={1.15}
        position={[3.4, 0, -1.6]}
        rotation={[0, Math.PI / 2, 0]}
        lowDetail={lowDetail}
      />
      <SimReadyProp
        file="models/simready/safety_fence_panel.glb"
        targetHeight={1.7}
        position={[-2.9, 0, 0.8]}
        rotation={[0, Math.PI / 2, 0]}
        lowDetail={lowDetail}
      />
      <SimReadyProp
        file="models/simready/safety_fence_door.glb"
        targetHeight={2.05}
        position={[-1.4, 0, 2.45]}
        lowDetail={lowDetail}
      />
      <SimReadyProp
        file="models/simready/floor_impact_guard.glb"
        targetHeight={0.28}
        position={[2.4, 0, 2.25]}
        lowDetail={lowDetail}
      />
      <SimReadyProp
        file="models/simready/hmi_touch_kiosk.glb"
        targetHeight={1.28}
        position={[1.5, 0, 2.55]}
        rotation={[0, -0.35, 0]}
        lowDetail={lowDetail}
      />
      <SimReadyProp
        file="models/simready/tote_lidded_blue.glb"
        targetHeight={0.34}
        position={[3.4, 0.92, -1.6]}
        lowDetail={lowDetail}
      />
    </group>
  );
}

/** WS3: U-Shaped Goods-to-Person Station + SimReady Deluxe Packing Bench, Barcode Peripherals, Put-Wall & Operator. */
function UPickingStation({ station }: { station: StationDef }) {
  const quality = useUI((s) => s.quality);
  const lowDetail = quality === 'low';
  const kit = useBlenderKitClone('models/kit/upick_station.glb', ['UPick_Light_Strip'], !lowDetail);
  const lightStrip = useMemo(
    () => (kit?.getObjectByName('UPick_Light_Strip') as THREE.Mesh | undefined) ?? null,
    [kit],
  );

  // Driven by the wave-boosted sim clock so the lamps freeze while paused and scale with speed + Peak Wave.
  useFrame(() => {
    if (lightStrip && (lightStrip.material as THREE.MeshStandardMaterial).emissiveIntensity !== undefined) {
      (lightStrip.material as THREE.MeshStandardMaterial).emissiveIntensity =
        1.0 + 0.65 * Math.sin(sim.boostedClockSec * 3.5);
    }
  });

  return (
    <group position={[station.x, 0, station.z]}>
      <StationHitBox station={station} w={7.8} h={3.8} d={5.4} />
      {kit && <primitive object={kit} />}

      {/* SimReady GTP Packing Bench + Barcode Printer/Scanner + Put-Wall + Curved Roller Feed */}
      <SimReadyProp
        file="models/simready/packing_workstation_deluxe.glb"
        targetHeight={2.05}
        position={[3.9, 0, 0.35]}
        rotation={[0, Math.PI, 0]}
        lowDetail={lowDetail}
      />
      <SimReadyProp
        file="models/simready/picking_shelf_unit.glb"
        targetHeight={2.15}
        position={[-4.2, 0, 0.5]}
        rotation={[0, Math.PI / 2, 0]}
        lowDetail={lowDetail}
      />
      <SimReadyProp
        file="models/simready/barcode_printer.glb"
        targetHeight={0.34}
        position={[3.2, 0.88, 0.25]}
        rotation={[0, Math.PI, 0]}
        lowDetail={lowDetail}
      />
      <SimReadyProp
        file="models/simready/barcode_scanner.glb"
        targetHeight={0.32}
        position={[4.4, 0.88, 0.25]}
        rotation={[0, Math.PI, 0]}
        lowDetail={lowDetail}
      />
      <SimReadyProp
        file="models/simready/tote_crate_blue.glb"
        targetHeight={0.28}
        position={[3.8, 0.88, 0.35]}
        lowDetail={lowDetail}
      />
      <SimReadyProp
        file="models/simready/conveyor_curve_90.glb"
        targetHeight={1.15}
        position={[-6.4, 0, -4.2]}
        rotation={[0, Math.PI / 2, 0]}
        lowDetail={lowDetail}
      />
      <SimReadyProp
        file="models/simready/hmi_touch_kiosk.glb"
        targetHeight={1.25}
        position={[-2.9, 0, 2.4]}
        rotation={[0, 0.4, 0]}
        lowDetail={lowDetail}
      />
      {/* 1:1 Warehouse Operator with hard hat at the GTP picking bench */}
      <WarehouseOperator position={[3.8, 0, 1.45]} rotationY={Math.PI} lowDetail={lowDetail} />
    </group>
  );
}

/** WS2: Outbound Cell with SimReady 5-Sided DWS Vision Conveyor, 6-Axis Robotic Arm + Vacuum Gripper & Safety Fencing. */
function OutboundLoopStation({ station }: { station: StationDef }) {
  const armTurret = useRef<THREE.Group>(null);
  const quality = useUI((s) => s.quality);
  const lowDetail = quality === 'low';
  const kit = useBlenderKitClone('models/kit/outbound_dws_cell.glb', [], !lowDetail);
  const cardboardTex = useMemo(() => makeCardboardTexture(), []);
  const boxMat = useMemo(
    () => new THREE.MeshStandardMaterial({ map: cardboardTex, roughness: 0.82 }),
    [cardboardTex],
  );

  // Driven by the wave-boosted sim clock so the arm freezes while paused and scales with speed + Peak Wave.
  useFrame(() => {
    if (armTurret.current) {
      armTurret.current.rotation.y = Math.sin(sim.boostedClockSec * 1.15) * 0.85;
    }
  });

  return (
    <group position={[station.x, 0, station.z]}>
      <StationHitBox station={station} w={9.0} h={3.8} d={5.6} />
      {kit && <primitive object={kit} />}

      {/* Real NVIDIA SimReady 5-sided DWS Vision Scanner over Powered Roller Conveyor */}
      <SimReadyProp
        file="models/simready/conveyor_dws_gantry.glb"
        targetHeight={2.35}
        position={[-4.8, 0, -2.1]}
        rotation={[0, Math.PI / 2, 0]}
        lowDetail={lowDetail}
      />

      {/* Robotic Arm Palletizing Cell with Vacuum EOAT Gripper & Wire-Mesh Safety Perimeter */}
      <group position={[1.8, 0, 0.4]}>
        <group ref={armTurret} position={[0, 0.7, 0]}>
          <SimReadyRoboticArm lowDetail={lowDetail} />
        </group>
        {!lowDetail ? (
          <SimReadyProp
            file="models/simready/pallet_boxes_loaded.glb"
            targetHeight={0.86}
            position={[1.85, 0, 0]}
            lowDetail={lowDetail}
          />
        ) : (
          <>
            <mesh position={[1.85, 0.08, 0]} castShadow receiveShadow>
              <boxGeometry args={[1.25, 0.16, 1.1]} />
              <meshStandardMaterial color="#8c5a2b" roughness={0.85} />
            </mesh>
            <mesh position={[1.85, 0.52, 0]} castShadow material={boxMat}>
              <boxGeometry args={[1.05, 0.72, 0.9]} />
            </mesh>
          </>
        )}
        <SimReadyProp
          file="models/simready/safety_fence_panel.glb"
          targetHeight={1.7}
          position={[0.4, 0, 2.1]}
          lowDetail={lowDetail}
        />
        <SimReadyProp
          file="models/simready/safety_fence_panel.glb"
          targetHeight={1.7}
          position={[1.75, 0, 2.1]}
          lowDetail={lowDetail}
        />
        <SimReadyProp
          file="models/simready/safety_fence_panel.glb"
          targetHeight={1.7}
          position={[3.1, 0, 0.7]}
          rotation={[0, Math.PI / 2, 0]}
          lowDetail={lowDetail}
        />
      </group>

      <SimReadyProp
        file="models/simready/hmi_touch_kiosk.glb"
        targetHeight={1.25}
        position={[-1.4, 0, 2.3]}
        rotation={[0, 0.25, 0]}
        lowDetail={lowDetail}
      />
      <SimReadyProp
        file="models/simready/barcode_printer.glb"
        targetHeight={0.34}
        position={[-2.2, 0.92, 0.55]}
        lowDetail={lowDetail}
      />
      <WarehouseOperator position={[-2.2, 0, 1.65]} rotationY={Math.PI} lowDetail={lowDetail} />
    </group>
  );
}

/** WS4: Pallet Staging Zone Kiosk, Real SimReady Stacked/Wrapped Pallets & Guardrails. */
function PalletStagingStation({ station }: { station: StationDef }) {
  const quality = useUI((s) => s.quality);
  const lowDetail = quality === 'low';
  return (
    <group position={[station.x, 0, station.z]}>
      <StationHitBox station={station} w={6.5} h={3.2} d={8.0} />
      {lowDetail ? (
        <>
          <mesh position={[0, 0.75, 0]} castShadow>
            <boxGeometry args={[0.14, 1.5, 0.14]} />
            <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.4} />
          </mesh>
          <mesh position={[0, 1.55, 0]} rotation={[0, -Math.PI / 4, 0]} castShadow>
            <boxGeometry args={[0.62, 0.42, 0.06]} />
            <meshStandardMaterial color="#0b3d91" emissive="#0284c7" emissiveIntensity={0.75} />
          </mesh>
        </>
      ) : (
        <SimReadyProp
          file="models/simready/hmi_touch_kiosk.glb"
          targetHeight={1.32}
          position={[0, 0, 0]}
          rotation={[0, -Math.PI / 4, 0]}
          lowDetail={lowDetail}
        />
      )}
      <SimReadyProp
        file="models/simready/pallet_boxes_loaded.glb"
        targetHeight={0.85}
        position={[-1.4, 0, -2.5]}
        lowDetail={lowDetail}
      />
      <SimReadyProp
        file="models/simready/pallet_wrapped.glb"
        targetHeight={0.76}
        position={[-1.4, 0, 7.2]}
        lowDetail={lowDetail}
      />
      <SimReadyProp
        file="models/simready/steel_guardrail.glb"
        targetHeight={1.0}
        position={[-4.2, 0, -2.5]}
        rotation={[0, Math.PI / 2, 0]}
        lowDetail={lowDetail}
      />
      <SimReadyProp
        file="models/simready/steel_guardrail.glb"
        targetHeight={1.0}
        position={[-4.2, 0, 2.5]}
        rotation={[0, Math.PI / 2, 0]}
        lowDetail={lowDetail}
      />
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

/** Real NVIDIA SimReady 3-bay autonomous robot charging bank + highway guardrails & bollards. */
function IndustrialSafetyProps() {
  const quality = useUI((s) => s.quality);
  const lowDetail = quality === 'low';
  if (lowDetail) return null;

  return (
    <group>
      {/* 3-Bay SimReady Industrial Robot Charging Station Bank at Smart Charging Zone */}
      <SimReadyProp
        file="models/simready/robot_charger_bank.glb"
        targetHeight={1.65}
        position={[41.0, 0, 30.8]}
        rotation={[0, Math.PI / 2, 0]}
        lowDetail={lowDetail}
      />
      <SimReadyProp
        file="models/simready/floor_impact_guard.glb"
        targetHeight={0.28}
        position={[36.4, 0, 29.8]}
        rotation={[0, Math.PI / 2, 0]}
        lowDetail={lowDetail}
      />
      <SimReadyProp
        file="models/simready/floor_impact_guard.glb"
        targetHeight={0.28}
        position={[45.6, 0, 29.8]}
        rotation={[0, Math.PI / 2, 0]}
        lowDetail={lowDetail}
      />

      {/* Orange Steel Highway Guardrails bordering pedestrian walkway & AMR corridor */}
      {[-38, -22, -4, 14, 30].map((gx) => (
        <SimReadyProp
          key={gx}
          file="models/simready/steel_guardrail.glb"
          targetHeight={0.98}
          position={[gx, 0, 28.4]}
          lowDetail={lowDetail}
        />
      ))}

      {/* Yellow Steel Safety Bollards protecting high-bay rack corners */}
      {[
        [-38.8, -22.2],
        [-38.8, -12.0],
        [-13.2, -22.2],
        [-13.2, -12.0],
        [-8.8, -22.2],
        [-8.8, -12.0],
        [16.8, -22.2],
        [16.8, -12.0],
      ].map(([bx, bz], i) => (
        <SimReadyProp
          key={i}
          file="models/fuel/safety_bollard.glb"
          targetHeight={0.96}
          position={[bx, 0, bz]}
          lowDetail={lowDetail}
        />
      ))}
    </group>
  );
}

function Conveyor({ points }: { points: Array<[number, number]> }) {
  const parcels = useRef<THREE.Group>(null);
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

  useFrame(() => {
    const g = parcels.current;
    if (!g) return;
    const progress = (sim.boostedClockSec * 0.032) % 1;
    g.children.forEach((child, i) => {
      const u = (progress + i / g.children.length) % 1;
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
        ) : s.kind === 'pallet' ? (
          <PalletStagingStation key={s.id} station={s} />
        ) : null,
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

      <IndustrialSafetyProps />
    </group>
  );
}
