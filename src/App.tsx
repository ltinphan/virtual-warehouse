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

  // Guided tour: fly to the current stop, then auto-advance every 6 s unless ?tourManual=1.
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
      <div
        ref={(el) => {
          pillPortal.current = el;
        }}
        className="vw-pill-layer"
      />
      <div className="vw-canvas" onPointerDown={() => setTour(false)}>
        {/* Notice: no key={quality} so switching High/Med/Low updates dpr & shadows in-place without resetting the camera */}
        <Canvas
          shadows={quality === 'low' ? false : 'soft'}
          dpr={quality === 'high' ? [1, 2] : quality === 'medium' ? [1, 1.5] : [1, 1]}
          camera={{ position: [48, 42, 56], fov: 45, near: 0.1, far: 550 }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
          onPointerMissed={() => useUI.getState().select(null)}
        >
          <WarehouseScene />
          <OrbitControls
            makeDefault
            enableDamping
            dampingFactor={0.08}
            minDistance={4}
            maxDistance={155}
            maxPolarAngle={Math.PI / 2 - 0.02}
            target={[-2, 1.5, -2]}
          />
        </Canvas>
      </div>
      <Hud />
    </div>
  );
}
