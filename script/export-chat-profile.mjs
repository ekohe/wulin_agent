import {createHash} from 'node:crypto';
import {mkdir,readFile,readdir,lstat,writeFile} from 'node:fs/promises';
import {dirname,join,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
if(process.argv.length!==3) throw new Error('Usage: node script/export-chat-profile.mjs EMPTY_OUTPUT_DIRECTORY');
const target=resolve(process.argv[2]);
let existing;
try { existing=await readdir(target); } catch(error) { if(error.code!=='ENOENT') throw error; }
if(existing?.length) throw new Error('Profile output must be empty; existing assets will not be overwritten');
const ignored=new Set(['node_modules','vendor','public','artifacts','__pycache__']);
const contents=new Map();
async function collect(source,relative) {
  const metadata=await lstat(source);
  if(metadata.isSymbolicLink()) throw new Error('Profile sources must not contain symlinks');
  if(metadata.isDirectory()) {
    for(const entry of (await readdir(source)).sort()) {
      if(!ignored.has(entry)) await collect(join(source,entry),join(relative,entry));
    }
  } else if(metadata.isFile()) contents.set(relative.split(sep).join('/'),await readFile(source));
}
await collect(join(root,'script/create-chat-starter.mjs'),'script/create-chat-starter.mjs');
await collect(join(root,'templates/chat-starter'),'templates/chat-starter');
const {templateVersion}=JSON.parse(contents.get('templates/chat-starter/package.json')).chatStarter;
const files={};
for(const [name,bytes] of [...contents].sort(([a],[b])=>a < b ? -1 : a > b ? 1 : 0)) {
  const path=join(target,...name.split('/'));await mkdir(dirname(path),{recursive:true});await writeFile(path,bytes);
  files[name]=createHash('sha256').update(bytes).digest('hex');
}
await writeFile(join(target,'manifest.json'),JSON.stringify({version:1,profile:'python-react',templateVersion,files},null,2)+'\n');
console.log(`Exported ${contents.size} pinned profile files to ${target}`);
