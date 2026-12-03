/**
 * Hall structure: steel columns, open roof trusses and rows of emissive
 * ceiling light panels positioned cleanly above the 9.6 m 8-level ASRS racks
 * and 9.8 m telescopic ACR masts (`HALL.wallH = 10.8 m`).
 */
import { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { HALL } from '../sim/layout';

function useInstanced(
  transforms: Array<{ p: [number, number, number]; s: [number, number, number] }>,
  material: THREE.Material,
  castShadow = true,
): THREE.InstancedMesh {
  return useMemo(() => {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const m = new THREE.InstancedMesh(geo, material, Math.max(1, transforms.length));
    m.castShadow = castShadow;
    m.receiveShadow = true;
    m.raycast = () => undefined;
    const dummy = new THREE.Object3D();
    transforms.forEach((t, i) => {
      dummy.position.set(...t.p);
      dummy.scale.set(...t.s);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    return m;
  }, [transforms, material, castShadow]);
}

export function Structure() {
  const steel = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#7d8894', roughness: 0.55, metalness: 0.4 }),
    [],
  );
  const panelMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#fdf6e3',
        emissive: '#fff3d6',
        emissiveIntensity: 1.8,
        roughness: 0.4,
      }),
    [],
  );

  const trussY = HALL.wallH - 0.45;
  const purlinY = HALL.wallH - 0.15;
  const lightY = HALL.wallH - 0.65;

  const columns = useMemo(() => {
    const t: Array<{ p: [number, number, number]; s: [number, number, number] }> = [];
    for (let x = -48; x <= 48; x += 12) {
      t.push({ p: [x, HALL.wallH / 2, -HALL.z + 0.4], s: [0.42, HALL.wallH, 0.42] });
    }
    for (let z = -28; z <= 28; z += 11) {
      t.push({ p: [-HALL.x + 0.4, HALL.wallH / 2, z], s: [0.42, HALL.wallH, 0.42] });
    }
    for (const z of [-28, -15, -5, 5, 15, 28]) {
      t.push({ p: [HALL.x - 0.4, HALL.wallH / 2, z], s: [0.42, HALL.wallH, 0.42] });
    }
    return t;
  }, []);

  const trusses = useMemo(() => {
    const t: Array<{ p: [number, number, number]; s: [number, number, number] }> = [];
    for (const z of [-27, -16.5, -6, 4.5, 15, 25.5]) {
      t.push({ p: [0, trussY, z], s: [HALL.x * 2, 0.32, 0.22] });
    }
    for (let x = -45; x <= 45; x += 15) {
      t.push({ p: [x, purlinY, 0], s: [0.16, 0.22, HALL.z * 2] });
    }
    return t;
  }, [trussY, purlinY]);

  const panels = useMemo(() => {
    const t: Array<{ p: [number, number, number]; s: [number, number, number] }> = [];
    for (const z of [-23, -11.5, 0, 11.5, 23]) {
      for (let x = -44; x <= 44; x += 11) {
        t.push({ p: [x, lightY, z], s: [2.6, 0.08, 1.3] });
      }
    }
    return t;
  }, [lightY]);

  const columnMesh = useInstanced(columns, steel, true);
  const trussMesh = useInstanced(trusses, steel, false);
  const panelMesh = useInstanced(panels, panelMat, false);

  useLayoutEffect(() => {
    return () => {
      columnMesh.geometry.dispose();
      trussMesh.geometry.dispose();
      panelMesh.geometry.dispose();
      steel.dispose();
      panelMat.dispose();
      columnMesh.dispose();
      trussMesh.dispose();
      panelMesh.dispose();
    };
  }, [columnMesh, trussMesh, panelMesh, steel, panelMat]);

  return (
    <group>
      <primitive object={columnMesh} />
      <primitive object={trussMesh} />
      <primitive object={panelMesh} />
    </group>
  );
}
