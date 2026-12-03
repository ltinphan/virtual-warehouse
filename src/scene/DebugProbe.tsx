import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { sim } from '../sim/engine';

declare global {
  interface Window {
    __vwProject?: (x: number, y: number, z: number) => [number, number];
    __vwRobots?: Array<{ id: string; x: number; y: number; z: number }>;
  }
}

/**
 * Test hooks for the Playwright checks (same pattern as StatsProbe's
 * __vwStats): project world coords to screen pixels, and the robots'
 * current screen positions so a click test can hit a moving robot.
 * Harmless in production — read-only window properties.
 */
export function DebugProbe() {
  const v = useRef(new THREE.Vector3());
  useFrame(({ camera, size }) => {
    window.__vwProject = (x, y, z) => {
      v.current.set(x, y, z).project(camera);
      return [
        (v.current.x * 0.5 + 0.5) * size.width,
        (-v.current.y * 0.5 + 0.5) * size.height,
      ];
    };
    window.__vwRobots = sim.robots.map((r) => {
      v.current.set(r.pos.x, 0.9, r.pos.z).project(camera);
      return {
        id: r.id,
        x: (v.current.x * 0.5 + 0.5) * size.width,
        y: (-v.current.y * 0.5 + 0.5) * size.height,
        z: v.current.z,
      };
    });
  });
  return null;
}
