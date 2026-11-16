import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readArtifact} from '../artifact.mjs';
test('artifact config resolves relative files and explicit URLs without fallback',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'chat-artifact-'));t.after(()=>rm(dir,{recursive:true,force:true}));const file=join(dir,'config.json');
 await writeFile(join(dir,'package.tgz'),'archive');await writeFile(file,JSON.stringify({version:1,path:'package.tgz'}));
 assert.equal((await readArtifact(file)).toString(),'archive');
 await writeFile(file,JSON.stringify({version:1,url:'https://artifacts.example/package.tgz'}));
 let calls=0;const fetch=async(url,options)=>{calls++;assert.equal(options.redirect,'error');return new Response('archive');};
 assert.equal((await readArtifact(file,{fetch})).toString(),'archive');assert.equal(calls,1);
 await assert.rejects(readArtifact(file,{fetch:async()=>new Response('missing',{status:404})}),/HTTP 404/);
 for(const config of [{version:1,path:'a',url:'https://example.com'}, {version:1,path:'a',url:null}, {version:1,url:'http://example.com/archive'}, {version:1,url:'https://user:password@example.com/archive'}]){
  await writeFile(file,JSON.stringify(config));await assert.rejects(readArtifact(file,{fetch:async()=>assert.fail('Must reject before download')}));
 }
});
