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
import { ShuttleBlock } from './ShuttleBlock';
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
 * Image-based lighting from a procedural room environment (PMREM) + ACES Filmic
 * tone mapping so beveled Blender PBR metals and plastics reflect realistic highlights.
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
    scene.environmentIntensity = 0.58;
    return () => {
      scene.environment = null;
      envTex.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
}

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
  const cyanMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.75 }),
    [],
  );
  const walkMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#e3e3df', roughness: 0.85 }),
    [],
  );

  const crosswalk = useMemo(() => {
    const geo = new THREE.BoxGeometry(0.55, 0.012, 1.9);
    const mat = new THREE.MeshStandardMaterial({ color: '#e8e8e4', roughness: 0.85 });
    const spots: Array<[number, number]> = [];
    for (const cx of [-34, -10, 16]) {
      for (let i = 0; i < 5; i++) spots.push([cx - 1.6 + i * 0.8, 30.2]);
    }
    const m = new THREE.InstancedMesh(geo, mat, spots.length);
    m.receiveShadow = true;
    m.raycast = () => undefined;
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

  const highwayLines: Array<[number, number, number, number]> = [
    [-8, -5.2, 78, Math.PI / 2],
    [-8, 14.5, 78, Math.PI / 2],
    [28.5, -4, 54, 0],
  ];

  return (
    <group>
      {highwayLines.map(([x, z, len, angle], i) => (
        <mesh key={i} position={[x, 0.012, z]} rotation={[0, angle, 0]} receiveShadow material={laneMat}>
          <boxGeometry args={[0.18, 0.012, len]} />
        </mesh>
      ))}
      {ACR_AISLES.map((a) => {
        const len = Math.abs(a.xMax - a.transferX) + 2;
        const cx = (a.block === 'A' ? a.transferX + a.xMax : a.xMin + a.transferX) / 2;
        return (
          <mesh key={a.id} position={[cx, 0.013, a.z]} rotation={[0, Math.PI / 2, 0]} material={cyanMat}>
            <boxGeometry args={[0.1, 0.012, len]} />
          </mesh>
        );
      })}
      {[29.2, 31.2].map((z) => (
        <mesh key={z} position={[-6, 0.012, z]} receiveShadow material={walkMat}>
          <boxGeometry args={[88, 0.012, 0.14]} />
        </mesh>
      ))}
      <primitive object={crosswalk} />
      {/* Dock pallet staging zones */}
      <mesh position={[31.5, 0.015, -15]} rotation={[-Math.PI / 2, 0, 0]} material={zoneMat}>
        <planeGeometry args={[5.2, 11]} />
      </mesh>
      <mesh position={[31.5, 0.015, 5]} rotation={[-Math.PI / 2, 0, 0]} material={zoneMat}>
        <planeGeometry args={[5.2, 11]} />
      </mesh>
      {/* Keep-clear hatch in front of inductive charging pads */}
      <mesh position={[41, 0.015, 28.5]} rotation={[-Math.PI / 2, 0, 0]} material={hatchMat}>
        <planeGeometry args={[9.5, 2.8]} />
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
      <fog attach="fog" args={['#9aa1a8', 95, 250]} />
      <EnvironmentMap />

      <directionalLight
        position={[42, 58, 26]}
        intensity={2.1}
        color="#fff1dc"
        castShadow={quality !== 'low'}
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-left={-66}
        shadow-camera-right={66}
        shadow-camera-top={66}
        shadow-camera-bottom={-66}
        shadow-camera-near={1}
        shadow-camera-far={190}
        shadow-bias={-0.0003}
        shadow-normalBias={0.03}
      />
      <hemisphereLight args={['#b9c6d4', '#6f6257', 0.52]} />

      {quality !== 'low' && (
        <>
          <spotLight
            position={[40, 10.0, 0]}
            target={dockTarget}
            angle={0.65}
            penumbra={0.7}
            intensity={280}
            distance={50}
            decay={1.8}
            color="#ffe9c4"
          />
          <primitive object={dockTarget} position={[49, 0, 0]} />
          <spotLight
            position={[-11, 10.0, -16]}
            target={rackTarget}
            angle={0.72}
            penumbra={0.7}
            intensity={280}
            distance={50}
            decay={1.8}
            color="#ffe9c4"
          />
          <primitive object={rackTarget} position={[-11, 0, -16]} />
        </>
      )}

      <mesh position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow material={floorMat}>
        <planeGeometry args={[HALL.x * 2, HALL.z * 2]} />
      </mesh>
      <FloorMarkings />

      <mesh position={[0, HALL.wallH / 2, -HALL.z]} receiveShadow material={wallMat}>
        <boxGeometry args={[HALL.x * 2, HALL.wallH, 0.4]} />
      </mesh>
      <mesh position={[-HALL.x, HALL.wallH / 2, 0]} receiveShadow material={wallMat}>
        <boxGeometry args={[0.4, HALL.wallH, HALL.z * 2]} />
      </mesh>

      <Structure />
      <Racks />
      <ShuttleBlock />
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
