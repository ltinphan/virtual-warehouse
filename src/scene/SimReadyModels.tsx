import { useEffect, useState } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

declare global {
  interface Window {
    __vwBlenderKitLoaded?: string[];
    __vwRobotsLoaded?: string[];
    __vwFuelLoaded?: string[];
    __vwSimReadyLoaded?: string[];
    __vwSimReadyErrors?: string[];
  }
}

const templateCache = new Map<string, Promise<THREE.Group>>();
let sharedKtx2: KTX2Loader | null = null;

function baseUrl(relPath: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${relPath.replace(/^\.?\//, '')}`;
}

function getKtx2Loader(gl: THREE.WebGLRenderer): KTX2Loader {
  if (!sharedKtx2) {
    sharedKtx2 = new KTX2Loader();
    sharedKtx2.setTranscoderPath(baseUrl('basis/'));
    sharedKtx2.detectSupport(gl);
  }
  return sharedKtx2;
}

function recordLoaded(relFile: string) {
  if (relFile.startsWith('models/kit/')) {
    if (!window.__vwBlenderKitLoaded) window.__vwBlenderKitLoaded = [];
    if (!window.__vwBlenderKitLoaded.includes(relFile)) window.__vwBlenderKitLoaded.push(relFile);
  } else if (relFile.startsWith('models/robots/')) {
    if (!window.__vwRobotsLoaded) window.__vwRobotsLoaded = [];
    if (!window.__vwRobotsLoaded.includes(relFile)) window.__vwRobotsLoaded.push(relFile);
  } else if (relFile.startsWith('models/fuel/')) {
    if (!window.__vwFuelLoaded) window.__vwFuelLoaded = [];
    if (!window.__vwFuelLoaded.includes(relFile)) window.__vwFuelLoaded.push(relFile);
  } else {
    if (!window.__vwSimReadyLoaded) window.__vwSimReadyLoaded = [];
    if (!window.__vwSimReadyLoaded.includes(relFile)) window.__vwSimReadyLoaded.push(relFile);
  }
}

function recordError(relFile: string, err: unknown) {
  if (!window.__vwSimReadyErrors) window.__vwSimReadyErrors = [];
  window.__vwSimReadyErrors.push(`${relFile}: ${String(err)}`);
}

/**
 * Load an exact 1:1 metric `.glb` authored in Blender (`public/models/kit/*.glb`),
 * preserving its exact origin, scale, and named articulated rig hierarchy.
 */
function loadBlenderKitTemplate(
  relFile: string,
  gl: THREE.WebGLRenderer,
  castShadows = true,
): Promise<THREE.Group> {
  const key = `kit:${relFile}:${castShadows}`;
  const cached = templateCache.get(key);
  if (cached) return cached;

  const promise = MeshoptDecoder.ready.then(
    () =>
      new Promise<THREE.Group>((resolve, reject) => {
        const loader = new GLTFLoader();
        loader.setMeshoptDecoder(MeshoptDecoder);
        loader.setKTX2Loader(getKtx2Loader(gl));

        loader.load(
          baseUrl(relFile),
          (gltf) => {
            const root = gltf.scene;
            root.traverse((obj) => {
              if ((obj as THREE.Mesh).isMesh) {
                const m = obj as THREE.Mesh;
                m.castShadow = castShadows;
                m.receiveShadow = true;
                m.raycast = () => undefined;
              }
            });
            recordLoaded(relFile);
            resolve(root);
          },
          undefined,
          (err) => {
            recordError(relFile, err);
            reject(err);
          },
        );
      }),
  );

  templateCache.set(key, promise);
  return promise;
}

/**
 * Clone a Blender `.glb` kit and isolate materials on specified dynamic indicator
 * node names (e.g. `ACR_Beacon`, `K50_Status_LED`) so per-robot LED color updates
 * never mutate sibling instances.
 */
export function useBlenderKitClone(
  relFile: string,
  isolatedMaterialNodes: string[] = [],
  castShadows = true,
): THREE.Group | null {
  const gl = useThree((s) => s.gl);
  const [clone, setClone] = useState<THREE.Group | null>(null);
  const isoKey = isolatedMaterialNodes.join(',');

  useEffect(() => {
    let cancelled = false;
    loadBlenderKitTemplate(relFile, gl, castShadows)
      .then((tpl) => {
        if (cancelled) return;
        const inst = tpl.clone(true);
        if (isoKey) {
          for (const nodeName of isoKey.split(',')) {
            const target = inst.getObjectByName(nodeName);
            if (target && (target as THREE.Mesh).isMesh) {
              const mesh = target as THREE.Mesh;
              if (Array.isArray(mesh.material)) {
                mesh.material = mesh.material.map((m) => m.clone());
              } else if (mesh.material) {
                mesh.material = mesh.material.clone();
              }
            }
          }
        }
        setClone(inst);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [relFile, isoKey, castShadows, gl]);

  return clone;
}

function loadNormalizedSimReadyTemplate(
  relFile: string,
  targetHeight: number,
  gl: THREE.WebGLRenderer,
  rotationY = 0,
): Promise<THREE.Group> {
  const key = `simready:${relFile}:${targetHeight}:${rotationY}`;
  const cached = templateCache.get(key);
  if (cached) return cached;

  const promise = MeshoptDecoder.ready.then(
    () =>
      new Promise<THREE.Group>((resolve, reject) => {
        const loader = new GLTFLoader();
        loader.setMeshoptDecoder(MeshoptDecoder);
        loader.setKTX2Loader(getKtx2Loader(gl));
        loader.register(() => ({ name: 'KHR_physics_rigid_bodies' }) as never);

        loader.load(
          baseUrl(relFile),
          (gltf) => {
            const inner = gltf.scene;
            if (rotationY !== 0) inner.rotation.y = rotationY;
            inner.updateMatrixWorld(true);

            const box = new THREE.Box3().setFromObject(inner);
            const size = box.getSize(new THREE.Vector3());
            const center = box.getCenter(new THREE.Vector3());
            const scale = targetHeight / Math.max(0.01, size.y);

            const wrapper = new THREE.Group();
            const scaledRoot = new THREE.Group();
            scaledRoot.scale.setScalar(scale);
            scaledRoot.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
            scaledRoot.add(inner);

            scaledRoot.traverse((obj) => {
              if ((obj as THREE.Mesh).isMesh) {
                const m = obj as THREE.Mesh;
                m.castShadow = false;
                m.receiveShadow = true;
                m.raycast = () => undefined;
                const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
                for (const mat of mats) {
                  const phys = mat as THREE.MeshPhysicalMaterial;
                  if (typeof phys.transmission === 'number' && phys.transmission > 0) {
                    phys.transmission = 0;
                    phys.transparent = true;
                    phys.opacity = Math.min(phys.opacity || 1, 0.38);
                    phys.needsUpdate = true;
                  }
                }
              }
            });

            wrapper.add(scaledRoot);
            recordLoaded(relFile);
            resolve(wrapper);
          },
          undefined,
          (err) => {
            recordError(relFile, err);
            reject(err);
          },
        );
      }),
  );

  templateCache.set(key, promise);
  return promise;
}

export function useSimReadyClone(
  relFile: string,
  targetHeight: number,
  rotationY = 0,
  enabled = true,
): THREE.Group | null {
  const gl = useThree((s) => s.gl);
  const [clone, setClone] = useState<THREE.Group | null>(null);

  useEffect(() => {
    if (!enabled) {
      setClone(null);
      return;
    }
    let cancelled = false;
    loadNormalizedSimReadyTemplate(relFile, targetHeight, gl, rotationY)
      .then((tpl) => {
        if (!cancelled) setClone(tpl.clone(true));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [relFile, targetHeight, rotationY, enabled, gl]);

  return clone;
}

/** NVIDIA SimReady Counterbalance Forklift (CC-BY-4.0: vehicle_forklift_blue_a01) */
export function SimReadyForkliftBody({ lowDetail = false }: { lowDetail?: boolean }) {
  const model = useSimReadyClone('models/simready/forklift.glb', 2.05, 0, !lowDetail);
  if (model && !lowDetail) {
    return <primitive object={model} />;
  }
  // Solid 4-pillar ROPS overhead guard fallback for low-detail / phone tier
  return (
    <group>
      <mesh position={[0, 0.45, -0.25]} castShadow>
        <boxGeometry args={[1.12, 0.68, 1.55]} />
        <meshStandardMaterial color="#1d4ed8" roughness={0.45} metalness={0.35} />
      </mesh>
      {[
        [-0.46, -0.72],
        [0.46, -0.72],
        [-0.46, 0.36],
        [0.46, 0.36],
      ].map(([px, pz], idx) => (
        <mesh key={idx} position={[px, 1.32, pz]} castShadow>
          <boxGeometry args={[0.07, 1.1, 0.07]} />
          <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.45} />
        </mesh>
      ))}
      <mesh position={[0, 1.88, -0.18]} castShadow>
        <boxGeometry args={[1.02, 0.06, 1.18]} />
        <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.45} />
      </mesh>
      <mesh position={[-0.28, 0.14, 0.88]}>
        <boxGeometry args={[0.12, 0.06, 0.95]} />
        <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.6} />
      </mesh>
      <mesh position={[0.28, 0.14, 0.88]}>
        <boxGeometry args={[0.12, 0.06, 0.95]} />
        <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.6} />
      </mesh>
    </group>
  );
}

/** NVIDIA SimReady Industrial Robotic Arm (CC-BY-4.0: robotic_system_arm_b01) + Vacuum EOAT Gripper */
export function SimReadyRoboticArm({ lowDetail = false }: { lowDetail?: boolean }) {
  const model = useSimReadyClone('models/simready/robot_arm.glb', 1.55, 0, !lowDetail);
  return (
    <group>
      {model && !lowDetail ? (
        <primitive object={model} />
      ) : (
        <mesh position={[0, 0.55, 0]} castShadow>
          <cylinderGeometry args={[0.16, 0.22, 1.1, 14]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.4} metalness={0.5} />
        </mesh>
      )}
      {/* 4-cup pneumatic Vacuum EOAT Gripper mounted at wrist reach */}
      <group position={[0.72, 1.08, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.42, 0.06, 0.30]} />
          <meshStandardMaterial color="#334155" roughness={0.42} metalness={0.62} />
        </mesh>
        {[
          [-0.14, -0.09],
          [0.14, -0.09],
          [-0.14, 0.09],
          [0.14, 0.09],
        ].map(([gx, gz], idx) => (
          <mesh key={idx} position={[gx, -0.055, gz]}>
            <cylinderGeometry args={[0.022, 0.036, 0.055, 10]} />
            <meshStandardMaterial color="#0284c7" roughness={0.35} metalness={0.2} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** NVIDIA SimReady Low-Profile Pallet Jack (CC-BY-4.0: palletJack_lowProfile_a01) */
export function SimReadyPalletJack({ lowDetail = false }: { lowDetail?: boolean }) {
  const model = useSimReadyClone('models/simready/pallet_jack.glb', 1.15, 0, !lowDetail);
  if (model && !lowDetail) {
    return <primitive object={model} />;
  }
  return (
    <group>
      <mesh position={[0, 0.12, 0]} castShadow>
        <boxGeometry args={[0.68, 0.12, 1.35]} />
        <meshStandardMaterial color="#eab308" roughness={0.5} metalness={0.3} />
      </mesh>
    </group>
  );
}

/**
 * Generic cached & auto-grounded NVIDIA SimReady / OpenRobotics Gazebo Fuel `.glb` prop.
 * Renders null on `lowDetail` tier so mobile / software WebGL stays within frame budgets.
 */
export function SimReadyProp({
  file,
  targetHeight,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  lowDetail = false,
}: {
  file: string;
  targetHeight: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  lowDetail?: boolean;
}) {
  const model = useSimReadyClone(file, targetHeight, 0, !lowDetail);
  if (!model || lowDetail) return null;
  return (
    <group position={position} rotation={rotation}>
      <primitive object={model} />
    </group>
  );
}

/**
 * OpenRobotics Warehouse Operator (CC0: Casual female) paired with an NVIDIA SimReady
 * hard hat (CC-BY-4.0: ppe_helmet_hardHat_a01) for 1:1 human scale at GTP workstations.
 */
export function WarehouseOperator({
  position = [0, 0, 0],
  rotationY = 0,
  lowDetail = false,
}: {
  position?: [number, number, number];
  rotationY?: number;
  lowDetail?: boolean;
}) {
  const body = useSimReadyClone('models/fuel/warehouse_operator.glb', 1.68, 0, !lowDetail);
  const hat = useSimReadyClone('models/simready/hardhat_ppe.glb', 0.18, 0, !lowDetail);
  if (lowDetail || !body) return null;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <primitive object={body} />
      {hat && (
        <group position={[0, 1.56, 0.01]}>
          <primitive object={hat} />
        </group>
      )}
    </group>
  );
}
