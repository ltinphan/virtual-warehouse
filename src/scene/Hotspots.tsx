import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { getRobot } from '../sim/engine';
import { HOTSPOTS } from '../sim/layout';
import { pillPortalRef } from '../sim/portal';
import { useUI } from '../sim/store';

/**
 * Pill that follows AMR-01 around the floor.
 *
 * NOTE: this used to live inside the Amr component, but drei Html nested
 * that deep never mounted its portal (the "Next AMR Fleet" pill was absent
 * from the DOM in every headless run, while the scene-level pills mounted
 * fine). Rendered at scene level here with a useFrame-driven anchor group
 * instead — same visible behaviour, working portal.
 */
function FleetPill() {
  const anchor = useRef<THREE.Group>(null);
  const select = useUI((s) => s.select);
  const labelsOn = useUI((s) => s.labelsOn);
  useFrame(() => {
    const r = getRobot('AMR-01');
    const g = anchor.current;
    if (!r || !g) return;
    g.position.set(r.pos.x, 1.7, r.pos.z);
  });
  return (
    <group ref={anchor}>
      <Html center zIndexRange={[10, 0]} portal={pillPortalRef}>
        <div
          className={`vw-pill clickable${labelsOn ? '' : ' hidden'}`}
          role="button"
          onClick={(e) => {
            e.stopPropagation();
            select({ type: 'robot', id: 'AMR-01' });
          }}
        >
          Next AMR Fleet
        </div>
      </Html>
    </group>
  );
}

/**
 * Blue pill hotspot labels (our own implementation of the original's UX
 * pattern). Pills that map to an entity are clickable and open its side
 * panel; the rest are labels only.
 *
 * NOTE: labels are hidden with CSS (display:none) instead of unmounting
 * the drei Html portals — unmounting them all at once on toggle threw
 * "NotFoundError: removeChild" from drei's portal cleanup in React 19.
 */
export function Hotspots() {
  const labelsOn = useUI((s) => s.labelsOn);
  const select = useUI((s) => s.select);
  return (
    <group>
      {HOTSPOTS.filter((h) => !h.robotId).map((h) => (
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
              {h.label}
            </div>
          ) : (
            <div className={`vw-pill${labelsOn ? '' : ' hidden'}`}>{h.label}</div>
          )}
        </Html>
      ))}
      <FleetPill />
    </group>
  );
}
