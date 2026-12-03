#!/usr/bin/env node
/**
 * Post-processes Blender-exported `.glb` kit files in `public/models/kit/`
 * using `@gltf-transform` (dedup, prune, weld, quantize + Meshopt compression)
 * so every asset loads instantaneously in WebGL while preserving exact
 * articulated node names (`ACR_Lift_Carriage`, `ACR_Fork_Stage1`, etc.).
 */
import { readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';

const __dirname = dirname(fileURLToPath(import.meta.url));
const kitDir = join(__dirname, '..', 'public', 'models', 'kit');

await MeshoptEncoder.ready;

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

const files = readdirSync(kitDir).filter((f) => f.endsWith('.glb'));

for (const f of files) {
  const full = join(kitDir, f);
  const beforeKb = Math.round(statSync(full).size / 1024);
  const doc = await io.read(full);

  await doc.transform(
    dedup(),
    prune({ keepLeaves: true, keepAttributes: true }),
    quantize(),
    reorder({ encoder: MeshoptEncoder }),
  );

  // Enable EXT_meshopt_compression on binary buffers
  const ext = doc.createExtension(
    ALL_EXTENSIONS.find((e) => e.EXTENSION_NAME === 'EXT_meshopt_compression'),
  );
  ext.setRequired(true);

  await io.write(full, doc);
  const afterKb = Math.round(statSync(full).size / 1024);
  console.log(`  [OPT] ${f}: ${beforeKb} KB -> ${afterKb} KB (Meshopt + Quantized)`);
}
