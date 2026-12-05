import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';

const scratchBox = new THREE.Box3();

/**
 * True when a robot hitbox (tagged `userData.robotHitbox`) is hit along the same pointer ray
 * at a point inside this zone hitbox's volume. Zone-level hitboxes (rack rows, stations,
 * Block C) should then yield so the robot standing inside them receives the event, while
 * robots far behind the zone still do not steal clicks aimed at the zone.
 */
export function robotInsideZoneHit(e: ThreeEvent<MouseEvent | PointerEvent>): boolean {
  scratchBox.setFromObject(e.eventObject).expandByScalar(0.5);
  return e.intersections.some((hit) => hit.object.userData?.robotHitbox && scratchBox.containsPoint(hit.point));
}
