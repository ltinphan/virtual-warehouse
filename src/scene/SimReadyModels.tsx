import { useEffect, useState } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

declare global {
  interface Window {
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
  if (!window.__vwSimReadyLoaded) window.__vwSimReadyLoaded = [];
  if (!window.__vwSimReadyLoaded.includes(relFile)) {
    window.__vwSimReadyLoaded.push(relFile);
  }
}

function recordError(relFile: string, err: unknown) {
  if (!window.__vwSimReadyErrors) window.__vwSimReadyErrors = [];
  window.__vwSimReadyErrors.push(`${relFile}: ${String(err)}`);
}

function loadNormalizedTemplate(
  relFile: string,
  targetHeight: number,
  gl: THREE.WebGLRenderer,
  rotationY = 0,
): Promise<THREE.Group> {
  const key = `${relFile}:${targetHeight}:${rotationY}`;
  const cached = templateCache.get(key);
  if (cached) return cached;

  const promise = MeshoptDecoder.ready.then(
    () =>
      new Promise<THREE.Group>((resolve, reject) => {
        const loader = new GLTFLoader();
        loader.setMeshoptDecoder(MeshoptDecoder);
        loader.setKTX2Loader(getKtx2Loader(gl));
        // Silence benign Omniverse physics extension metadata present in SimReady assets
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
    loadNormalizedTemplate(relFile, targetHeight, gl, rotationY)
      .then((tpl) => {
        if (!cancelled) {
          setClone(tpl.clone(true));
        }
      })
      .catch(() => {
        // Keep clean procedural fallback if asset fails to decode
      });
    return () => {
      cancelled = true;
    };
  }, [relFile, targetHeight, rotationY, enabled, gl]);

  return clone;
}

/** NVIDIA SimReady Counterbalance Forklift (CC-BY-4.0: vehicle_forklift_blue_a01) */
export function SimReadyForkliftBody({ lowDetail = false }: { lowDetail?: boolean }) {
  // Verified from glTF node coordinates: sm_fork_a01 sits at +Z (+0.86 m) and rear rudder at -Z (-0.31 m)
  const model = useSimReadyClone('models/simready/forklift.glb', 2.05, 0, !lowDetail);
  if (model && !lowDetail) {
    return <primitive object={model} />;
  }
  return (
    <group>
      <mesh position={[0, 0.45, -0.25]} castShadow>
        <boxGeometry args={[1.12, 0.68, 1.55]} />
        <meshStandardMaterial color="#1d4ed8" roughness={0.45} metalness={0.35} />
      </mesh>
      <mesh position={[0, 1.32, -0.15]} castShadow>
        <boxGeometry args={[1.0, 1.1, 1.2]} />
        <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.4} wireframe />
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

/** NVIDIA SimReady Shuttle AMR Chassis (CC-BY-4.0: robotics_small_bot_a01) */
export function SimReadyAmrBody({ lowDetail = false }: { lowDetail?: boolean }) {
  const model = useSimReadyClone('models/simready/small_amr.glb', 0.46, 0, !lowDetail);
  if (model && !lowDetail) {
    return <primitive object={model} />;
  }
  return (
    <group>
      <mesh position={[0, 0.24, 0]} castShadow>
        <boxGeometry args={[0.92, 0.28, 1.24]} />
        <meshStandardMaterial color="#1f2937" roughness={0.45} metalness={0.35} />
      </mesh>
    </group>
  );
}

/** NVIDIA SimReady Industrial Robotic Arm (CC-BY-4.0: robotic_system_arm_b01) */
export function SimReadyRoboticArm({ lowDetail = false }: { lowDetail?: boolean }) {
  const model = useSimReadyClone('models/simready/robot_arm.glb', 1.55, 0, !lowDetail);
  if (model && !lowDetail) {
    return <primitive object={model} />;
  }
  return (
    <group>
      <mesh position={[0, 0.55, 0]} castShadow>
        <cylinderGeometry args={[0.16, 0.22, 1.1, 14]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.4} metalness={0.5} />
      </mesh>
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
