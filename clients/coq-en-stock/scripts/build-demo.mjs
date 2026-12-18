// Bundles the engine for the page: site/js/moteur-demo.js (the demonstration, when no server answers /api).
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const r = await build({ entryPoints: [here('../server/demo/browser.js')], outfile: here('../site/js/moteur-demo.js'), bundle: true, format: 'iife', globalName: 'CoqDemo', target: 'es2020', minify: true, legalComments: 'none',
  banner: { js: '/* Coq en Stock · le moteur de la démonstration (généré par scripts/build-demo.mjs : ne pas modifier à la main) */' }, metafile: true });
console.log(Object.entries(r.metafile.outputs).map(([f, o]) => f + ' ' + Math.round(o.bytes / 1024) + ' ko').join('\n'));
