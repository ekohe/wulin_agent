import './build-openui.mjs';
import {build} from 'esbuild';
import {mkdir,copyFile} from 'node:fs/promises';
await mkdir('public', {recursive:true});
await build({entryPoints:['web/app.jsx'], bundle:true, format:'esm', jsx:'automatic', minify:true, define:{'process.env.NODE_ENV':JSON.stringify('production')}, outfile:'public/app.js'});
await copyFile('index.html','public/index.html');
