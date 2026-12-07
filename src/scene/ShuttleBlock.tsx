import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { sim } from '../sim/engine';
import { SHUTTLE_BLOCK, SHUTTLE_CROSS_AISLE_LANE, slotFilled } from '../sim/layout';
import { useUI, type Quality } from '../sim/store';
import { SimReadyProp } from './SimReadyModels';
import { robotInsideZoneHit } from './hitPriority';
import { makeCardboardTexture } from './textures';

const PALLET_FILL: Record<Quality, number> = { high: 0.72, medium: 0.54, low: 0.36 };

/**
 * Block C — 4-Way Shuttle High-Density Pallet Storage System (12 cols × 5 deep lanes × 4 levels)
 * paired with an automated Vertical Pallet Lifter tower on the East end of the main X-rail.
 */
export function ShuttleBlock() {
  const quality = useUI((s) => s.quality);
  const select = useUI((s) => s.select);
  const lowDetail = quality === 'low';
  const fill = PALLET_FILL[quality];
  const lifterCarriage = useRef<THREE.Group>(null);
  const sb = SHUTTLE_BLOCK;

  const totalW = sb.cols * sb.colPitch; // 24.0 m
  const totalD = sb.lanes * sb.lanePitch; // 7.0 m
  const startX = sb.x - ((sb.cols - 1) * sb.colPitch) / 2;
  const startZ = sb.z - ((sb.lanes - 1) * sb.lanePitch) / 2;

  const cardboardTex = useMemo(() => makeCardboardTexture(), []);

  // Instanced structural rack steel (uprights + orthogonal 4-way X & Z C-channel guide rails)
  const structureMesh = useMemo(() => {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.48, metalness: 0.52 });
    const items: Array<{ p: [number, number, number]; s: [number, number, number]; c: string }> = [];

    // Vertical structural columns on grid intersections (every 2 columns along X, every lane edge along Z)
    for (let c = 0; c <= sb.cols; c += 2) {
      const x = sb.x - totalW / 2 + c * sb.colPitch;
      for (let l = 0; l <= sb.lanes; l++) {
        const z = sb.z - totalD / 2 + l * sb.lanePitch;
        items.push({ p: [x, sb.rackHeight / 2, z], s: [0.10, sb.rackHeight, 0.10], c: '#1e3a5f' });
        // Yellow floor-level column impact shoe
        items.push({ p: [x, 0.22, z], s: [0.16, 0.44, 0.16], c: '#eab308' });
      }
    }

    // 4 pallet levels: galvanized dual Z-rails per column + dual X cross-aisle rails on center lane (l=2)
    for (const y of sb.levels) {
      // Main cross-aisle X-rails (center lane z = sb.z) extending right into the Vertical Lifter shaft
      const railLenX = totalW + 2.6;
      const railCenterX = sb.x + 1.3;
      for (const dz of [-0.46, 0.46]) {
        items.push({ p: [railCenterX, y - 0.05, sb.z + dz], s: [railLenX, 0.09, 0.08], c: '#0284c7' });
      }
      // Deep Z-lane pallet support & shuttle guide rails along every column
      for (let c = 0; c < sb.cols; c++) {
        const cx = startX + c * sb.colPitch;
        for (const dx of [-0.48, 0.48]) {
          items.push({ p: [cx + dx, y - 0.05, sb.z], s: [0.08, 0.09, totalD], c: '#cbd5e1' });
        }
      }
      // Perimeter orange tie beams
      for (const zEdge of [sb.z - totalD / 2, sb.z + totalD / 2]) {
        items.push({ p: [sb.x, y - 0.08, zEdge], s: [totalW, 0.10, 0.08], c: '#ea580c' });
      }
    }

    const mesh = new THREE.InstancedMesh(geo, mat, items.length);
    mesh.castShadow = !lowDetail;
    mesh.receiveShadow = true;
    mesh.raycast = () => undefined;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    items.forEach((it, idx) => {
      dummy.position.set(...it.p);
      dummy.scale.set(...it.s);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
      col.set(it.c);
      mesh.setColorAt(idx, col);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    return mesh;
  }, [sb, totalW, totalD, startX, lowDetail]);

  // Instanced Euro pallets + shrink-wrapped cargo cubes filling deep Z-lanes (center lane 2 stays clear for X-rail)
  const { palletBases, cargoBoxes } = useMemo(() => {
    const maxSlots = sb.cols * (sb.lanes - 1) * sb.levels.length;
    const baseGeo = new THREE.BoxGeometry(1.20, 0.14, 1.00);
    const baseMat = new THREE.MeshStandardMaterial({ color: '#9a6b38', roughness: 0.85 });
    const baseMesh = new THREE.InstancedMesh(baseGeo, baseMat, maxSlots);
    baseMesh.receiveShadow = true;
    baseMesh.raycast = () => undefined;

    const cargoGeo = new THREE.BoxGeometry(1.12, 1.02, 0.92);
    const cargoMat = new THREE.MeshStandardMaterial({ map: cardboardTex, roughness: 0.72, metalness: 0.05 });
    const cargoMesh = new THREE.InstancedMesh(cargoGeo, cargoMat, maxSlots);
    cargoMesh.castShadow = !lowDetail;
    cargoMesh.receiveShadow = true;
    cargoMesh.raycast = () => undefined;

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const tintPalette = ['#d8b98a', '#c9a675', '#d0e2f0', '#cbd5e1', '#e2c99e'];
    let count = 0;

    for (let lv = 0; lv < sb.levels.length; lv++) {
      const y = sb.levels[lv];
      for (let c = 0; c < sb.cols; c++) {
        const cx = startX + c * sb.colPitch;
        for (let l = 0; l < sb.lanes; l++) {
          if (l === SHUTTLE_CROSS_AISLE_LANE) continue; // Center lane is the open 4-way X cross-aisle
          if (!slotFilled(`C-L${lv}`, l, c, fill)) continue;
          const cz = startZ + l * sb.lanePitch;
          dummy.position.set(cx, y + 0.07, cz);
          dummy.updateMatrix();
          baseMesh.setMatrixAt(count, dummy.matrix);

          dummy.position.set(cx, y + 0.65, cz);
          dummy.updateMatrix();
          cargoMesh.setMatrixAt(count, dummy.matrix);
          col.set(tintPalette[(lv * 7 + c * 3 + l) % tintPalette.length]);
          cargoMesh.setColorAt(count, col);
          count++;
        }
      }
    }

    baseMesh.count = count;
    baseMesh.instanceMatrix.needsUpdate = true;
    baseMesh.computeBoundingSphere();

    cargoMesh.count = count;
    cargoMesh.instanceMatrix.needsUpdate = true;
    if (cargoMesh.instanceColor) cargoMesh.instanceColor.needsUpdate = true;
    cargoMesh.computeBoundingSphere();
    return { palletBases: baseMesh, cargoBoxes: cargoMesh };
  }, [sb, startX, startZ, fill, cardboardTex, lowDetail]);

  useLayoutEffect(() => {
    return () => {
      structureMesh.geometry.dispose();
      (structureMesh.material as THREE.Material).dispose();
      structureMesh.dispose();
      palletBases.geometry.dispose();
      (palletBases.material as THREE.Material).dispose();
      palletBases.dispose();
      cargoBoxes.geometry.dispose();
      (cargoBoxes.material as THREE.Material).dispose();
      cargoBoxes.dispose();
    };
  }, [structureMesh, palletBases, cargoBoxes]);

  useFrame(() => {
    if (lifterCarriage.current) {
      lifterCarriage.current.position.y = sim.lifterY;
    }
  });

  const lifterTowerH = sb.rackHeight + 0.8;

  return (
    <group>
      {/* Block C Click Hitbox -> WS5 Station Panel (yields to any robot hitbox on the same ray) */}
      <mesh
        position={[sb.x, sb.rackHeight / 2, sb.z]}
        onClick={(e) => {
          // Let shuttle/robot hitboxes inside Block C receive the click instead of the block-wide box
          if (robotInsideZoneHit(e)) return;
          e.stopPropagation();
          select({ type: 'station', id: 'WS5' });
        }}
        onPointerOver={(e) => {
          if (robotInsideZoneHit(e)) return;
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'auto';
        }}
      >
        <boxGeometry args={[totalW, sb.rackHeight, totalD]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      <primitive object={structureMesh} />
      <primitive object={palletBases} />
      <primitive object={cargoBoxes} />

      {/* Automated Vertical Pallet Lifter Tower (East end of main X-rail) */}
      <group position={[sb.lifterX, 0, sb.z]}>
        {[
          [-0.95, -0.95],
          [0.95, -0.95],
          [-0.95, 0.95],
          [0.95, 0.95],
        ].map(([px, pz], idx) => (
          <mesh key={idx} position={[px, lifterTowerH / 2, pz]} castShadow receiveShadow>
            <boxGeometry args={[0.14, lifterTowerH, 0.14]} />
            <meshStandardMaterial color="#1e293b" roughness={0.42} metalness={0.6} />
          </mesh>
        ))}
        {/* Top motor drive header */}
        <mesh position={[0, lifterTowerH + 0.12, 0]} castShadow>
          <boxGeometry args={[2.15, 0.24, 2.15]} />
          <meshStandardMaterial color="#0284c7" roughness={0.38} metalness={0.45} />
        </mesh>
        {/* Live animated Vertical Pallet Lifter carriage platform */}
        <group ref={lifterCarriage} position={[0, 0.25, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[1.76, 0.14, 1.64]} />
            <meshStandardMaterial color="#eab308" roughness={0.4} metalness={0.45} />
          </mesh>
          <SimReadyProp
            file="models/simready/pallet_wrapped.glb"
            targetHeight={0.72}
            position={[0, 0.07, 0]}
            lowDetail={lowDetail}
          />
        </group>

        {/* Ground-level outfeed roller conveyor + SimReady safety fencing & HMI kiosk */}
        <SimReadyProp
          file="models/simready/conveyor_straight.glb"
          targetHeight={1.05}
          position={[2.1, 0, 0]}
          rotation={[0, Math.PI / 2, 0]}
          lowDetail={lowDetail}
        />
        <SimReadyProp
          file="models/simready/pallet_boxes_loaded.glb"
          targetHeight={0.85}
          position={[4.2, 0, 0]}
          lowDetail={lowDetail}
        />
        <SimReadyProp
          file="models/simready/safety_fence_panel.glb"
          targetHeight={1.7}
          position={[0, 0, 1.45]}
          lowDetail={lowDetail}
        />
        <SimReadyProp
          file="models/simready/safety_fence_panel.glb"
          targetHeight={1.7}
          position={[0, 0, -1.45]}
          lowDetail={lowDetail}
        />
        <SimReadyProp
          file="models/simready/hmi_touch_kiosk.glb"
          targetHeight={1.25}
          position={[1.7, 0, 1.65]}
          rotation={[0, -0.4, 0]}
          lowDetail={lowDetail}
        />
      </group>
    </group>
  );
}
