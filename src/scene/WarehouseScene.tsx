import { HALL } from '../sim/layout';
import { useUI } from '../sim/store';
import { Amrs } from './Amrs';
import { CameraRig } from './CameraRig';
import { DebugProbe } from './DebugProbe';
import { Dock } from './Dock';
import { Hotspots } from './Hotspots';
import { Racks } from './Racks';
import { Stations } from './Stations';
import { StatsProbe } from './StatsProbe';

function FloorMarkings() {
  const mat = { color: '#d9a514', roughness: 0.8 };
  const lines: Array<[number, number, number, number]> = [
    // [x, z, length, angle] — aisle guide lines (all run along x, angle PI/2)
    [-12, -24.5, 68, Math.PI / 2],
    [-12, -3.5, 68, Math.PI / 2],
    [0, 10, 92, Math.PI / 2],
    [0, 28.5, 92, Math.PI / 2],
  ];
  return (
    <group>
      {lines.map(([x, z, len, angle], i) => (
        <mesh key={i} position={[x, 0.015, z]} rotation={[0, angle, 0]}>
          <boxGeometry args={[0.18, 0.01, len]} />
          <meshStandardMaterial {...mat} />
        </mesh>
      ))}
    </group>
  );
}

export function WarehouseScene() {
  const quality = useUI((s) => s.quality);
  const shadowSize = quality === 'high' ? 2048 : 1024;
  return (
    <>
      <color attach="background" args={['#eef1f4']} />
      <fog attach="fog" args={['#eef1f4', 140, 260]} />
      <ambientLight intensity={0.55} />
      <hemisphereLight args={['#ffffff', '#9aa5b1', 0.5]} />
      <directionalLight
        position={[40, 55, 25]}
        intensity={1.7}
        castShadow={quality !== 'low'}
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-left={-60}
        shadow-camera-right={60}
        shadow-camera-top={60}
        shadow-camera-bottom={-60}
        shadow-camera-near={1}
        shadow-camera-far={180}
        shadow-bias={-0.0004}
      />

      {/* floor */}
      <mesh position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[HALL.x * 2, HALL.z * 2]} />
        <meshStandardMaterial color="#dfe3e6" roughness={0.9} metalness={0.02} />
      </mesh>
      <FloorMarkings />

      {/* walls: north + west (south stays open so the camera can orbit in) */}
      <mesh position={[0, HALL.wallH / 2, -HALL.z]} receiveShadow>
        <boxGeometry args={[HALL.x * 2, HALL.wallH, 0.4]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.95} />
      </mesh>
      <mesh position={[-HALL.x, HALL.wallH / 2, 0]} receiveShadow>
        <boxGeometry args={[0.4, HALL.wallH, HALL.z * 2]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.95} />
      </mesh>

      <Racks />
      <Dock />
      <Stations />
      <Amrs />
      <Hotspots />
      <CameraRig />
      <StatsProbe />
      <DebugProbe />
    </>
  );
}
