import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useUI } from '../sim/store';

function smoothstep(t: number): number {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
}

/** Smoothly flies the camera to a requested preset (Overview/Front/Left/Right/Back). */
export function CameraRig() {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as OrbitControlsImpl | null;
  const preset = useUI((s) => s.preset);
  const anim = useRef<{
    t: number;
    fromPos: THREE.Vector3;
    fromTgt: THREE.Vector3;
    toPos: THREE.Vector3;
    toTgt: THREE.Vector3;
  } | null>(null);

  useEffect(() => {
    if (!preset) return;
    anim.current = {
      t: 0,
      fromPos: camera.position.clone(),
      fromTgt: controls?.target.clone() ?? new THREE.Vector3(0, 0, -2),
      toPos: new THREE.Vector3(...preset.pos),
      toTgt: new THREE.Vector3(...preset.target),
    };
  }, [preset, camera, controls]);

  useFrame((_, dt) => {
    const a = anim.current;
    if (!a) return;
    a.t += dt / 1.2;
    const k = smoothstep(a.t);
    camera.position.lerpVectors(a.fromPos, a.toPos, k);
    if (controls) {
      controls.target.lerpVectors(a.fromTgt, a.toTgt, k);
      controls.update();
    }
    if (a.t >= 1) anim.current = null;
  });

  return null;
}
