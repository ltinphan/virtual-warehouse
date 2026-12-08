// One-off diagnostic: dump the node tree, rest transforms and bounding boxes of
// the robot .glb files so the sim's rig animation can be checked against the
// authored geometry. Usage: node scripts/glb-inspect.mjs [file ...]
// (from the repo root).
import * as fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('usage: node scripts/glb-inspect.mjs <file.glb> [...]');
  process.exit(2);
}

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

const fmt = (v) => `[${v.x.toFixed(3)}, ${v.y.toFixed(3)}, ${v.z.toFixed(3)}]`;

for (const file of files) {
  console.log(`\n===== ${file} =====`);
  const buf = fs.readFileSync(file);
  const gltf = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
  const root = gltf.scene;
  root.updateMatrixWorld(true);

  const overall = new THREE.Box3().setFromObject(root);
  const size = overall.getSize(new THREE.Vector3());
  console.log(`OVERALL bbox min ${fmt(overall.min)} max ${fmt(overall.max)} size ${fmt(size)}`);

  const dump = (obj, depth) => {
    const indent = '  '.repeat(depth);
    const p = obj.position;
    const extra = obj.isMesh
      ? (() => {
          const b = new THREE.Box3().setFromObject(obj);
          const s = b.getSize(new THREE.Vector3());
          return ` worldBox min${fmt(b.min)} max${fmt(b.max)} size${fmt(s)}`;
        })()
      : '';
    console.log(`${indent}- ${obj.name || '(unnamed)'} [${obj.type}] pos${fmt(p)}${extra}`);
    for (const child of obj.children) dump(child, depth + 1);
  };
  for (const child of root.children) dump(child, 0);
}
