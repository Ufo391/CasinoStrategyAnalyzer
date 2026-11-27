// Bundles entry.js into vendor/codemirror.js (one ES module, minified). Run: npm install && npm run build
import { build } from 'esbuild';

await build({
  entryPoints: ['entry.js'],
  bundle: true,
  format: 'esm',
  minify: true,
  target: 'es2020',
  legalComments: 'eof',
  banner: { js: '/* CodeMirror 6 (MIT), gebündelt aus tools/codemirror – Lizenz: vendor/codemirror.LICENSE.txt */' },
  outfile: '../../vendor/codemirror.js',
});
console.log('vendor/codemirror.js geschrieben');
