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
    __vwCameraPos?: () => [number, number, number];
    __vwSim?: typeof sim;
  }
}

export function DebugProbe() {
  const v = useRef(new THREE.Vector3());
  useFrame(({ camera, size }) => {
    window.__vwSim = sim;
    window.__vwFlyTo = (pos, target) =>
      useUI.getState().requestPreset({ name: 'debug', pos, target });
    window.__vwCameraPos = () => [camera.position.x, camera.position.y, camera.position.z];
    window.__vwProject = (x, y, z) => {
      v.current.set(x, y, z).project(camera);
      return [
        (v.current.x * 0.5 + 0.5) * size.width,
        (-v.current.y * 0.5 + 0.5) * size.height,
      ];
    };
    window.__vwRobots = [...sim.robots]
      .sort((a, b) => b.pos.z - a.pos.z)
      .map((r) => {
        const targetY =
          r.kind === 'acr'
            ? 8.8
            : r.kind === 'forklift'
              ? 1.15
              : r.kind === 'shuttle'
                ? r.shuttleY + 0.45
                : 0.65;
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
