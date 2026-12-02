import { Html } from '@react-three/drei';
import { HOTSPOTS } from '../sim/layout';
import { useUI } from '../sim/store';

/** Blue pill hotspot labels (our own implementation of the original's UX pattern). */
export function Hotspots() {
  const labelsOn = useUI((s) => s.labelsOn);
  if (!labelsOn) return null;
  return (
    <group>
      {HOTSPOTS.filter((h) => !h.robotId).map((h) => (
        <Html key={h.id} position={h.pos} center zIndexRange={[10, 0]}>
          <div className="vw-pill">{h.label}</div>
        </Html>
      ))}
    </group>
  );
}
