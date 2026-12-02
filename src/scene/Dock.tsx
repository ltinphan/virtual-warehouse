import { useMemo } from 'react';
import * as THREE from 'three';
import { DOCK_DOORS } from '../sim/layout';

/** Canvas texture for the truck trailer side — own Next Robotics branding. */
function makeTrailerTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f4f6f8';
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#0b3d91';
  g.fillRect(0, 92, 512, 68);
  g.fillStyle = '#ffffff';
  g.font = 'bold 42px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('NEXT ROBOTICS', 256, 138);
  g.fillStyle = '#334155';
  g.font = '26px system-ui, sans-serif';
  g.fillText('AUTONOMOUS WAREHOUSE', 256, 198);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function Truck({ z }: { z: number }) {
  const sideTex = useMemo(() => makeTrailerTexture(), []);
  const white = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f4f6f8', roughness: 0.5, metalness: 0.1 }), []);
  const side = useMemo(
    () => new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.5, metalness: 0.1 }),
    [sideTex],
  );
  const dark = useMemo(() => new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.9 }), []);
  // Box material order: +x, -x, +y, -y, +z, -z — long sides are +z/-z.
  const trailerMats = [white, white, white, white, side, side];
  const wheels: Array<[number, number]> = [
    [39.5, -1.0],
    [39.5, 1.0],
    [44.5, -1.0],
    [44.5, 1.0],
    [47.6, -1.0],
    [47.6, 1.0],
  ];
  return (
    <group position={[0, 0, z]}>
      {/* trailer */}
      <mesh position={[42, 2.0, 0]} castShadow receiveShadow material={trailerMats}>
        <boxGeometry args={[8, 3.2, 2.6]} />
      </mesh>
      {/* cab */}
      <mesh position={[47.4, 1.5, 0]} castShadow receiveShadow material={white}>
        <boxGeometry args={[2.2, 2.6, 2.4]} />
      </mesh>
      <mesh position={[48.6, 1.1, 0]} castShadow material={dark}>
        <boxGeometry args={[0.3, 1.0, 2.2]} />
      </mesh>
      {wheels.map(([x, dz], i) => (
        <mesh key={i} position={[x, 0.45, dz]} rotation={[Math.PI / 2, 0, 0]} castShadow material={dark}>
          <cylinderGeometry args={[0.45, 0.45, 0.3, 16]} />
        </mesh>
      ))}
    </group>
  );
}

/** East wall with 5 dock doors, 5 trucks, pallet stacks. */
export function Dock() {
  const wallMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.95 }),
    [],
  );
  const doorMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.8, metalness: 0.2 }),
    [],
  );
  // Wall segments between doors (doors are 4 wide, 5 high; wall is 9 high).
  const segments: Array<[number, number, number, number]> = []; // [zCenter, length, yCenter, height]
  const edges = [-32, -22, -18, -12, -8, -2, 2, 8, 12, 18, 22, 32];
  for (let i = 0; i < edges.length; i += 2) {
    const z0 = edges[i];
    const z1 = edges[i + 1];
    segments.push([(z0 + z1) / 2, z1 - z0, 4.5, 9]);
  }
  return (
    <group>
      {segments.map(([zc, len, yc, h], i) => (
        <mesh key={i} position={[50, yc, zc]} receiveShadow material={wallMat}>
          <boxGeometry args={[0.4, h, len]} />
        </mesh>
      ))}
      {DOCK_DOORS.map((z) => (
        <group key={z}>
          {/* lintel above the door */}
          <mesh position={[50, 7, z]} receiveShadow material={wallMat}>
            <boxGeometry args={[0.4, 4, 4]} />
          </mesh>
          {/* door */}
          <mesh position={[49.7, 2.5, z]} material={doorMat}>
            <boxGeometry args={[0.2, 5, 4]} />
          </mesh>
          <Truck z={z} />
        </group>
      ))}
      {/* pallet stacks near the dock */}
      {[
        [36, -26, 0],
        [36, -24.4, 0.4],
        [38.5, -26, 0.8],
      ].map(([x, z, ry], i) => (
        <mesh key={i} position={[x, 0.7, z]} rotation={[0, ry, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.6, 1.4, 1.4]} />
          <meshStandardMaterial color={i === 1 ? '#c08a45' : '#b07a3e'} roughness={0.85} />
        </mesh>
      ))}
    </group>
  );
}
