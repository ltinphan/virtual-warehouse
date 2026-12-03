/**
 * Hall structure: steel columns, open roof trusses and rows of emissive
 * ceiling light panels. The roof is open framework (no solid ceiling) so
 * the high Overview camera still sees the floor — the trusses read as
 * structure from above and as a real ceiling from eye level.
 */
import { useMemo } from 'react';
import * as THREE from 'three';
import { HALL } from '../sim/layout';

function useInstanced(
  transforms: Array<{ p: [number, number, number]; s: [number, number, number] }>,
  material: THREE.Material,
): THREE.InstancedMesh {
  return useMemo(() => {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const m = new THREE.InstancedMesh(geo, material, Math.max(1, transforms.length));
    m.castShadow = true;
    m.receiveShadow = true;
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
  }, [transforms, material]);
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

  // Columns along the north and west walls, every 10 m.
  const columns = useMemo(() => {
    const t: Array<{ p: [number, number, number]; s: [number, number, number] }> = [];
    for (let x = -45; x <= 45; x += 10) t.push({ p: [x, HALL.wallH / 2, -HALL.z + 0.4], s: [0.4, HALL.wallH, 0.4] });
    for (let z = -25; z <= 25; z += 10) t.push({ p: [-HALL.x + 0.4, HALL.wallH / 2, z], s: [0.4, HALL.wallH, 0.4] });
    // East wall columns (between dock doors) — visible from the Front view.
    for (const z of [-27, -15, -5, 5, 15, 27]) t.push({ p: [HALL.x - 0.4, HALL.wallH / 2, z], s: [0.4, HALL.wallH, 0.4] });
    return t;
  }, []);

  // Roof trusses: deep beams spanning x at y≈8.6, plus purlins spanning z.
  const trusses = useMemo(() => {
    const t: Array<{ p: [number, number, number]; s: [number, number, number] }> = [];
    for (const z of [-26, -16, -6, 4, 14, 24]) {
      t.push({ p: [0, 8.55, z], s: [HALL.x * 2, 0.3, 0.2] });
    }
    for (let x = -45; x <= 45; x += 15) {
      t.push({ p: [x, 8.85, 0], s: [0.16, 0.22, HALL.z * 2] });
    }
    return t;
  }, []);

  // Ceiling light panels: 2.4 × 1.2 m emissive panels hanging just under
  // the trusses, in rows over the aisles and the dock apron.
  const panels = useMemo(() => {
    const t: Array<{ p: [number, number, number]; s: [number, number, number] }> = [];
    for (const z of [-22, -11, 0, 11, 22]) {
      for (let x = -44; x <= 44; x += 11) {
        t.push({ p: [x, 8.35, z], s: [2.6, 0.08, 1.3] });
      }
    }
    return t;
  }, []);

  const columnMesh = useInstanced(columns, steel);
  const trussMesh = useInstanced(trusses, steel);
  const panelMesh = useInstanced(panels, panelMat);

  return (
    <group>
      <primitive object={columnMesh} />
      <primitive object={trussMesh} />
      <primitive object={panelMesh} />
    </group>
  );
}
