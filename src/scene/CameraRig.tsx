import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { getRobot } from '../sim/engine';
import { useUI } from '../sim/store';

function smoothstep(t: number): number {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
}

/** Smoothly flies the camera to presets/zones/tour stops, or tracks a followed robot. */
export function CameraRig() {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as OrbitControlsImpl | null;
  const preset = useUI((s) => s.preset);
  const followRobotId = useUI((s) => s.followRobotId);

  const anim = useRef<{
    t: number;
    fromPos: THREE.Vector3;
    fromTgt: THREE.Vector3;
    toPos: THREE.Vector3;
    toTgt: THREE.Vector3;
  } | null>(null);

  const lastFollowPos = useRef<THREE.Vector3 | null>(null);
  const lastFollowedId = useRef<string | null>(null);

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

  // Cancel scripted framing animation immediately when the user orbits/zooms manually
  useEffect(() => {
    if (!controls) return;
    const ctrl = controls as unknown as THREE.EventDispatcher<{ start: object }>;
    const onUserStart = () => {
      anim.current = null;
    };
    ctrl.addEventListener('start', onUserStart);
    return () => ctrl.removeEventListener('start', onUserStart);
  }, [controls]);

  useFrame((_, dt) => {
    // 1. Follow-robot camera tracking (allows free user orbit while locking target to robot)
    if (followRobotId && controls) {
      const r = getRobot(followRobotId);
      if (r) {
        const focusY =
          r.kind === 'acr'
            ? Math.max(2.4, r.liftY * 0.75)
            : r.kind === 'shuttle'
              ? r.shuttleY + 0.7
              : 1.0;
        const desiredTgt = new THREE.Vector3(r.pos.x, focusY, r.pos.z);

        if (lastFollowedId.current !== followRobotId || !lastFollowPos.current) {
          lastFollowedId.current = followRobotId;
          lastFollowPos.current = desiredTgt.clone();
          // Smoothly frame the newly followed robot if camera is currently wide out
          const offset = r.kind === 'acr' ? new THREE.Vector3(11, 8, 13) : new THREE.Vector3(8, 6, 9);
          anim.current = {
            t: 0,
            fromPos: camera.position.clone(),
            fromTgt: controls.target.clone(),
            toPos: desiredTgt.clone().add(offset),
            toTgt: desiredTgt.clone(),
          };
        } else {
          const delta = desiredTgt.clone().sub(lastFollowPos.current);
          lastFollowPos.current.copy(desiredTgt);
          if (anim.current) {
            anim.current.toPos.add(delta);
            anim.current.toTgt.copy(desiredTgt);
          } else {
            camera.position.add(delta);
            controls.target.lerp(desiredTgt, Math.min(1, dt * 8));
            controls.update();
          }
        }
      }
    } else {
      lastFollowedId.current = null;
      lastFollowPos.current = null;
    }

    // 2. Smooth preset / framing flight
    const a = anim.current;
    if (!a) return;
    a.t += dt / 1.1;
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
