import { useEffect } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { WarehouseScene } from './scene/WarehouseScene';
import { startSim } from './sim/engine';
import { TOUR_STOPS } from './sim/layout';
import { pillPortal } from './sim/portal';
import { useUI } from './sim/store';
import { Hud } from './ui/Hud';

export function App() {
  const quality = useUI((s) => s.quality);
  const setTour = useUI((s) => s.setTour);
  const tourOn = useUI((s) => s.tourOn);
  const tourIndex = useUI((s) => s.tourIndex);
  const tourManual = useUI((s) => s.tourManual);
  const requestPreset = useUI((s) => s.requestPreset);

  useEffect(() => {
    startSim();
  }, []);

  // Guided tour: fly to the current stop, then auto-advance every 6 s.
  // The interval restarts on each stop change, so every stop gets a full 6 s
  // (a manual Next/Previous press resets the timer). ?tourManual=1 skips
  // the interval entirely (test hook for the slow headless page).
  useEffect(() => {
    if (!tourOn) return;
    requestPreset(TOUR_STOPS[tourIndex]);
    if (tourManual) return;
    const timer = setInterval(() => {
      useUI.getState().tourNext();
    }, 6000);
    return () => clearInterval(timer);
  }, [tourOn, tourIndex, requestPreset, tourManual]);

  // Esc closes the info panel and stops the tour.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      useUI.getState().select(null);
      useUI.getState().setTour(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="vw-root">
      {/* Stable portal layer for the 3D hotspot pills (see sim/portal.ts).
          Rendered before the Canvas so its ref is attached before any
          drei Html mounts — the pills land in this layer, not in the
          canvas wrapper. */}
      <div
        ref={(el) => {
          pillPortal.current = el;
        }}
        className="vw-pill-layer"
      />
      <div className="vw-canvas" onPointerDown={() => setTour(false)}>
        <Canvas
          key={quality}
          shadows={quality === 'low' ? false : 'soft'}
          dpr={quality === 'high' ? [1, 2] : quality === 'medium' ? [1, 1.5] : [1, 1]}
          camera={{ position: [40, 30, 48], fov: 45, near: 0.1, far: 500 }}
          gl={{ antialias: quality !== 'low', powerPreference: 'high-performance' }}
          onPointerMissed={() => useUI.getState().select(null)}
        >
          <WarehouseScene />
          <OrbitControls
            makeDefault
            enableDamping
            dampingFactor={0.08}
            minDistance={5}
            maxDistance={130}
            maxPolarAngle={Math.PI / 2 - 0.02}
            target={[0, 0, -2]}
          />
        </Canvas>
      </div>
      <Hud />
    </div>
  );
}
