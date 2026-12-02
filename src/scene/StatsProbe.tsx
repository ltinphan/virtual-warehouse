import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useUI } from '../sim/store';

declare global {
  interface Window {
    __vwT0?: number;
    __vwFirstFrameMs?: number;
    __vwStats?: { fps: number; calls: number; triangles: number };
  }
}

/**
 * Measures real FPS + renderer info and pushes them to the UI store
 * (throttled to 2 Hz so the HUD does not re-render every frame).
 * Also records time-to-first-frame on window for the Playwright check.
 */
export function StatsProbe() {
  const gl = useThree((s) => s.gl);
  const setStats = useUI((s) => s.setStats);
  const acc = useRef({ frames: 0, last: performance.now(), fps: 60 });

  useFrame(() => {
    const now = performance.now();
    if (window.__vwFirstFrameMs === undefined && window.__vwT0 !== undefined) {
      window.__vwFirstFrameMs = now - window.__vwT0;
    }
    acc.current.frames++;
    const elapsed = now - acc.current.last;
    if (elapsed >= 500) {
      const fps = (acc.current.frames * 1000) / elapsed;
      acc.current.fps = acc.current.fps * 0.5 + fps * 0.5;
      acc.current.frames = 0;
      acc.current.last = now;
      const info = gl.info.render;
      const stats = {
        fps: Math.round(acc.current.fps),
        calls: info.calls,
        triangles: info.triangles,
      };
      setStats(stats);
      window.__vwStats = stats;
    }
  });

  return null;
}
