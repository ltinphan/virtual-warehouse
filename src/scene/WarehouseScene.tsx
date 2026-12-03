import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { stepSimFromFrame } from '../sim/engine';
import { ACR_AISLES, HALL } from '../sim/layout';
import { useUI } from '../sim/store';
import { Amrs } from './Amrs';
import { CameraRig } from './CameraRig';
import { DebugProbe } from './DebugProbe';
import { Dock } from './Dock';
import { Hotspots } from './Hotspots';
import { Racks } from './Racks';
import { Stations } from './Stations';
import { StatsProbe } from './StatsProbe';
import { Structure } from './Structure';
import {
  makeFloorTexture,
  makeHatchTexture,
  makeWallTexture,
  makeZoneTexture,
} from './textures';

/**
 * Image-based lighting from a procedural room environment (PMREM) — no
 * downloaded HDR. Gives the PBR materials something to reflect so the
 * scene stops looking like flat shaded boxes.
 */
function EnvironmentMap() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.05;
    const pmrem = new THREE.PMREMGenerator(gl);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.55;
    return () => {
      scene.environment = null;
      envTex.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
}

/** Advance the simulation from the render loop (frame-rate driven). */
function SimStepper() {
  const simSpeed = useUI((s) => s.simSpeed);
  useFrame((_, dt) => {
    stepSimFromFrame(dt, simSpeed);
  });
  return null;
}

function FloorMarkings() {
  const zoneTex = useMemo(() => makeZoneTexture(), []);
  const hatchTex = useMemo(() => makeHatchTexture(), []);
  const laneMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#c9a227', roughness: 0.85 }),
    [],
  );
  const walkMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#e3e3df', roughness: 0.85 }),
    [],
  );
  const highwayMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#d9a514', roughness: 0.8 }),
    [],
  );
  const acrTrackMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.75 }),
    [],
  );
  // Yellow lane guide lines (run along x).
  const lanes: Array<[number, number, number]> = [
    [-12, -24.5, 68],
    [-12, -3.5, 68],
    [0, 10, 100],
    [0, 28.5, 100],
  ];
  // Main central shuttle highway boundaries + workstation front safety line
  // + dock staging boundary (runs north-south along x = 27.5).
  const highwayLines: Array<[number, number, number, number]> = [
    [-8, -4.5, 76, Math.PI / 2],
    [-8, 14.2, 76, Math.PI / 2],
    [-6, 29.5, 86, Math.PI / 2],
    [27.5, -4, 52, 0],
  ];
  // Pedestrian walkway along the front: two white edge lines + zebra
  // crossings in front of each workstation.
  const crosswalk = useMemo(() => {
    const geo = new THREE.BoxGeometry(0.55, 0.012, 1.9);
    const mat = new THREE.MeshStandardMaterial({ color: '#e8e8e4', roughness: 0.85 });
    const spots: Array<[number, number]> = [];
    for (const cx of [-34, -10, 16]) {
      for (let i = 0; i < 5; i++) spots.push([cx - 1.6 + i * 0.8, 29.6]);
    }
    const m = new THREE.InstancedMesh(geo, mat, spots.length);
    m.receiveShadow = true;
    const dummy = new THREE.Object3D();
    spots.forEach(([x, z], i) => {
      dummy.position.set(x, 0.012, z);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    return m;
  }, []);
  const zoneMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: zoneTex,
        transparent: true,
        roughness: 0.85,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    [zoneTex],
  );
  const hatchMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: hatchTex,
        transparent: true,
        roughness: 0.85,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    [hatchTex],
  );
  return (
    <group>
      {lanes.map(([x, z, len], i) => (
        <mesh key={i} position={[x, 0.012, z]} rotation={[0, Math.PI / 2, 0]} receiveShadow material={laneMat}>
          <boxGeometry args={[0.18, 0.012, len]} />
        </mesh>
      ))}
      {highwayLines.map(([x, z, len, angle], i) => (
        <mesh key={`h${i}`} position={[x, 0.015, z]} rotation={[0, angle, 0]} material={highwayMat}>
          <boxGeometry args={[0.18, 0.01, len]} />
        </mesh>
      ))}
      {/* Dedicated ACR narrow-aisle optical guidance tracks */}
      {ACR_AISLES.map((a) => {
        const len = Math.abs(a.xMax - a.transferX) + 2;
        const cx = (a.block === 'A' ? a.transferX + a.xMax : a.xMin + a.transferX) / 2;
        return (
          <mesh key={a.id} position={[cx, 0.014, a.z]} rotation={[0, Math.PI / 2, 0]} material={acrTrackMat}>
            <boxGeometry args={[0.1, 0.01, len]} />
          </mesh>
        );
      })}
      {/* walkway edge lines */}
      {[28.6, 30.6].map((z) => (
        <mesh key={z} position={[0, 0.012, z]} receiveShadow material={walkMat}>
          <boxGeometry args={[100, 0.012, 0.14]} />
        </mesh>
      ))}
      <primitive object={crosswalk} />
      {/* staging zones on the open middle floor */}
      <mesh position={[6, 0.015, 2]} rotation={[-Math.PI / 2, 0, 0]} material={zoneMat}>
        <planeGeometry args={[14, 6]} />
      </mesh>
      <mesh position={[24, 0.015, 2]} rotation={[-Math.PI / 2, 0, 0]} material={zoneMat}>
        <planeGeometry args={[11, 6]} />
      </mesh>
      {/* keep-clear hatch in front of the charging pads (CHG-1/CHG-2) */}
      <mesh position={[41, 0.015, 28]} rotation={[-Math.PI / 2, 0, 0]} material={hatchMat}>
        <planeGeometry args={[8, 2.6]} />
      </mesh>
    </group>
  );
}

export function WarehouseScene() {
  const quality = useUI((s) => s.quality);
  const shadowSize = quality === 'high' ? 2048 : 1024;
  const floorTex = useMemo(() => makeFloorTexture(), []);
  const wallTex = useMemo(() => makeWallTexture(), []);
  const floorMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.72,
        metalness: 0.08,
        envMapIntensity: 0.5,
      }),
    [floorTex],
  );
  const wallMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: wallTex,
        roughness: 0.92,
        metalness: 0.0,
        envMapIntensity: 0.25,
      }),
    [wallTex],
  );
  const dockTarget = useMemo(() => new THREE.Object3D(), []);
  const rackTarget = useMemo(() => new THREE.Object3D(), []);

  return (
    <>
      <SimStepper />
      <color attach="background" args={['#9aa1a8']} />
      <fog attach="fog" args={['#9aa1a8', 85, 230]} />
      <EnvironmentMap />
      {/* Key light: warm sun through the skylights, the only shadow caster. */}
      <directionalLight
        position={[40, 55, 25]}
        intensity={2.1}
        color="#fff1dc"
        castShadow={quality !== 'low'}
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-left={-64}
        shadow-camera-right={64}
        shadow-camera-top={64}
        shadow-camera-bottom={-64}
        shadow-camera-near={1}
        shadow-camera-far={190}
        shadow-bias={-0.0003}
        shadow-normalBias={0.03}
      />
      {/* Soft sky bounce + warm floor bounce; no flat ambient wash. */}
      <hemisphereLight args={['#b9c6d4', '#6f6257', 0.5]} />
      {/* Pools of warm light over the dock and the rack blocks.
          Skipped on Low: the tier is for phones/weak GPUs, and the
          hemisphere + env map already carry the look there. */}
      {quality !== 'low' && (
        <>
          <spotLight
            position={[38, 8.4, 0]}
            target={dockTarget}
            angle={0.65}
            penumbra={0.7}
            intensity={260}
            distance={45}
            decay={1.8}
            color="#ffe9c4"
          />
          <primitive object={dockTarget} position={[47, 0, 0]} />
          <spotLight
            position={[-12, 8.4, -14]}
            target={rackTarget}
            angle={0.7}
            penumbra={0.7}
            intensity={260}
            distance={45}
            decay={1.8}
            color="#ffe9c4"
          />
          <primitive object={rackTarget} position={[-12, 0, -14]} />
        </>
      )}

      {/* floor */}
      <mesh position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow material={floorMat}>
        <planeGeometry args={[HALL.x * 2, HALL.z * 2]} />
      </mesh>
      <FloorMarkings />

      {/* walls: north + west (south stays open so the camera can orbit in) */}
      <mesh position={[0, HALL.wallH / 2, -HALL.z]} receiveShadow material={wallMat}>
        <boxGeometry args={[HALL.x * 2, HALL.wallH, 0.4]} />
      </mesh>
      <mesh position={[-HALL.x, HALL.wallH / 2, 0]} receiveShadow material={wallMat}>
        <boxGeometry args={[0.4, HALL.wallH, HALL.z * 2]} />
      </mesh>

      <Structure />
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
