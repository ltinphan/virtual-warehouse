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
    startSim(() => useUI.getState().simSpeed);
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

  // Esc closes the info panel, stops follow mode, and exits the tour.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      useUI.getState().select(null);
      useUI.getState().setFollowRobot(null);
      useUI.getState().setTour(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="vw-root">
      {/* Stable portal layer for 3D hotspot pills (rendered before Canvas). */}
      <div
        ref={(el) => {
          pillPortal.current = el;
        }}
        className="vw-pill-layer"
      />
      <div className="vw-canvas" onPointerDown={() => setTour(false)}>
        {/* No key={quality} here on purpose: remounting the Canvas on a
            quality change used to reset the camera to the overview (n4).
            R3F applies dpr + shadows live; only antialias is fixed at
            context creation, so Low keeps AA until reload — acceptable. */}
        <Canvas
          shadows={quality === 'low' ? false : 'soft'}
          dpr={quality === 'high' ? [1, 2] : quality === 'medium' ? [1, 1.5] : [1, 1]}
          camera={{ position: [40, 30, 48], fov: 45, near: 0.1, far: 550 }}
          gl={{ antialias: quality !== 'low', powerPreference: 'high-performance' }}
          onPointerMissed={() => useUI.getState().select(null)}
        >
          <WarehouseScene />
          <OrbitControls
            makeDefault
            enableDamping
            dampingFactor={0.08}
            minDistance={4}
            maxDistance={150}
            maxPolarAngle={Math.PI / 2 - 0.02}
            target={[-2, 1, -2]}
          />
        </Canvas>
      </div>
      <Hud />
    </div>
  );
}
