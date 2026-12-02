import { useEffect } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { WarehouseScene } from './scene/WarehouseScene';
import { startSim } from './sim/engine';
import { PRESETS } from './sim/layout';
import { useUI } from './sim/store';
import { Hud } from './ui/Hud';

export function App() {
  const quality = useUI((s) => s.quality);
  const setTour = useUI((s) => s.setTour);
  const tourOn = useUI((s) => s.tourOn);
  const requestPreset = useUI((s) => s.requestPreset);

  useEffect(() => {
    startSim();
  }, []);

  // Guided tour: cycle the camera presets every 6 s until the user takes over.
  useEffect(() => {
    if (!tourOn) return;
    let i = 0;
    const timer = setInterval(() => {
      i = (i + 1) % PRESETS.length;
      requestPreset(PRESETS[i]);
    }, 6000);
    return () => clearInterval(timer);
  }, [tourOn, requestPreset]);

  return (
    <div className="vw-root">
      <div className="vw-canvas" onPointerDown={() => setTour(false)}>
        <Canvas
          key={quality}
          shadows={quality !== 'low'}
          dpr={quality === 'high' ? [1, 2] : quality === 'medium' ? [1, 1.5] : [1, 1]}
          camera={{ position: [46, 42, 54], fov: 45, near: 0.1, far: 500 }}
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
