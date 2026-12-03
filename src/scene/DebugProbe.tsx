import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { sim } from '../sim/engine';
import { useUI } from '../sim/store';

declare global {
  interface Window {
    __vwProject?: (x: number, y: number, z: number) => [number, number];
    __vwRobots?: Array<{ id: string; kind: string; x: number; y: number; z: number }>;
    __vwFlyTo?: (pos: [number, number, number], target: [number, number, number]) => void;
  }
}

/**
 * Test hooks for Playwright checks: project world coords to screen pixels,
 * and expose each robot's screen-projected click centre.
 */
export function DebugProbe() {
  const v = useRef(new THREE.Vector3());
  useFrame(({ camera, size }) => {
    window.__vwFlyTo = (pos, target) =>
      useUI.getState().requestPreset({ name: 'debug', pos, target });
    window.__vwProject = (x, y, z) => {
      v.current.set(x, y, z).project(camera);
      return [
        (v.current.x * 0.5 + 0.5) * size.width,
        (-v.current.y * 0.5 + 0.5) * size.height,
      ];
    };
    window.__vwRobots = sim.robots.map((r) => {
      const targetY = r.kind === 'acr' ? 3.2 : r.kind === 'forklift' ? 1.15 : 0.85;
      v.current.set(r.pos.x, targetY, r.pos.z).project(camera);
      return {
        id: r.id,
        kind: r.kind,
        x: (v.current.x * 0.5 + 0.5) * size.width,
        y: (-v.current.y * 0.5 + 0.5) * size.height,
        z: v.current.z,
      };
    });
  });
  return null;
}
