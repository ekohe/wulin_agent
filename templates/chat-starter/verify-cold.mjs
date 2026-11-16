import {mkdtemp,writeFile,rm,access} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';

// Run inside the receiving host's provisioned environment. No source checkout or
// preinstalled consumer dependencies are needed beyond the delivered profile.
const [materials,config,target]=process.argv.slice(2).map(value=>resolve(value));
if(!materials || !config || !target || process.argv.length!==5) throw new Error('Usage: node verify-cold.mjs MATERIALS ARTIFACT_CONFIG EMPTY_APP');
const scratch=await mkdtemp(join(tmpdir(),'chat-cold-'));
function run(command,args,cwd) {
  const result=spawnSync(command,args,{cwd,encoding:'utf8',env:{...process.env,npm_config_cache:join(scratch,'npm-cache')},maxBuffer:16*1024*1024});
  if(result.error || result.status!==0) throw new Error(`${command} failed: ${result.error?.message || result.stderr || result.stdout}`);
  return result.stdout;
}
try {
  const generator=join(materials,'script/create-chat-starter.mjs');
  const invalid=join(scratch,'invalid.tgz');await writeFile(invalid,'different package');
  const rejected=join(scratch,'must-not-exist');
  const probe=spawnSync(process.execPath,[generator,rejected,'--response-package',invalid],{encoding:'utf8'});
  if(probe.status===0 || !probe.stderr.includes('differs from the template lockfile')) throw new Error('Untrusted artifact was not rejected by lock integrity');
  try {await access(rejected);throw new Error('Rejected artifact created a consumer');} catch(error) {if(error.code!=='ENOENT')throw error;}
  run(process.execPath,[generator,target,'--artifact-config',config]);
  run('npm',['ci','--ignore-scripts','--no-audit','--no-fund'],target);
  const tests=run('npm',['test'],target);
  run('npm',['run','build'],target);run('npm',['ls','--all'],target);
  console.log(JSON.stringify({coldInstall:true,preinstalledConsumerDependencies:false,untrustedArtifactRejected:true,testsPassed:true,buildPassed:true,dependencyGraphPassed:true,target},null,2));
  console.log(tests);
} finally {await rm(scratch,{recursive:true,force:true});}
