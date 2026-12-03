import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { getRobot } from '../sim/engine';
import { HOTSPOTS, type Hotspot } from '../sim/layout';
import { pillPortalRef } from '../sim/portal';
import { useUI } from '../sim/store';

function RobotPill({ hotspot }: { hotspot: Hotspot }) {
  const anchor = useRef<THREE.Group>(null);
  const select = useUI((s) => s.select);
  const labelsOn = useUI((s) => s.labelsOn);
  const lang = useUI((s) => s.lang);

  useFrame(() => {
    if (!hotspot.robotId) return;
    const r = getRobot(hotspot.robotId);
    const g = anchor.current;
    if (!r || !g) return;
    g.position.set(r.pos.x, hotspot.robotY ?? 1.8, r.pos.z);
  });

  const text = lang === 'vi' ? hotspot.labelVi : hotspot.label;

  return (
    <group ref={anchor}>
      <Html center zIndexRange={[10, 0]} portal={pillPortalRef}>
        <div
          className={`vw-pill clickable${labelsOn ? '' : ' hidden'}`}
          role="button"
          onClick={(e) => {
            e.stopPropagation();
            if (hotspot.select) select(hotspot.select);
          }}
        >
          {text}
        </div>
      </Html>
    </group>
  );
}

/**
 * 3D hotspot pill labels rendered into a stable fixed portal layer so portals
 * mount cleanly once and hide via CSS when toggled.
 */
export function Hotspots() {
  const labelsOn = useUI((s) => s.labelsOn);
  const lang = useUI((s) => s.lang);
  const select = useUI((s) => s.select);
  return (
    <group>
      {HOTSPOTS.filter((h) => !h.robotId).map((h) => {
        const text = lang === 'vi' ? h.labelVi : h.label;
        return (
          <Html key={h.id} position={h.pos} center zIndexRange={[10, 0]} portal={pillPortalRef}>
            {h.select ? (
              <div
                className={`vw-pill clickable${labelsOn ? '' : ' hidden'}`}
                role="button"
                onClick={(e) => {
                  e.stopPropagation();
                  select(h.select!);
                }}
              >
                {text}
              </div>
            ) : (
              <div className={`vw-pill${labelsOn ? '' : ' hidden'}`}>{text}</div>
            )}
          </Html>
        );
      })}
      {HOTSPOTS.filter((h) => Boolean(h.robotId)).map((h) => (
        <RobotPill key={h.id} hotspot={h} />
      ))}
    </group>
  );
}
