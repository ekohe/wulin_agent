import {createHash} from 'node:crypto';
import {cp,mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import {dirname,join,relative,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

import {readArtifact} from '../templates/chat-starter/artifact.mjs';

const source=resolve(dirname(fileURLToPath(import.meta.url)),'../templates/chat-starter');
const args=process.argv.slice(2);
if(args.length!==3 || !['--response-package','--artifact-config'].includes(args[1])) throw new Error('Usage: node script/create-chat-starter.mjs TARGET (--response-package PACKED_RESPONSE_UI.tgz | --artifact-config HOST_CONFIG.json)');
const target=resolve(args[0]),archive=resolve(args[2]);
const distance=relative(source,target);
if(!distance || (!distance.startsWith('..'+sep) && distance!=='..' && !distance.startsWith(sep))) throw new Error('Choose a target outside the template directory');
let existing;
try { existing=await readdir(target); } catch(error) { if(error.code!=='ENOENT') throw error; }
if(existing?.length) throw new Error('Target is not empty; existing files will not be overwritten');
const lock=JSON.parse(await readFile(join(source,'package-lock.json'),'utf8'));
const {templateVersion}=JSON.parse(await readFile(join(source,'package.json'),'utf8')).chatStarter;
const pinned=lock.packages['node_modules/@wulin/response-ui'];
const bytes=args[1]==='--artifact-config' ? await readArtifact(archive) : await readFile(archive);
const integrity='sha512-'+createHash('sha512').update(bytes).digest('base64');
if(integrity!==pinned.integrity) throw new Error('Response package differs from the template lockfile. Explicitly update the pinned template artifact and rerun acceptance first.');
const omitted=new Set(['node_modules','vendor','public','artifacts','__pycache__']);
await mkdir(target,{recursive:true});
await cp(source,target,{recursive:true,filter:path=>relative(source,path).split(sep).every(part=>!omitted.has(part))});
await mkdir(join(target,'vendor'));
await writeFile(join(target,'vendor',pinned.resolved.split('/').at(-1)),bytes);
await writeFile(join(target,'.chat-starter.json'),JSON.stringify({templateVersion,responsePackageVersion:pinned.version,responsePackageIntegrity:integrity,conversationProtocolVersion:2,uiProtocol:'openui-source-composition',ownership:'Generated once; subsequent edits belong to the receiving host.'},null,2)+'\n');
console.log(`Created chat starter: ${target}\nNext: cd to that directory, npm ci, npm test, npm run build; see README.md for server/model configuration.`);
