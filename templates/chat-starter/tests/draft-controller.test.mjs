import test from 'node:test';
import assert from 'node:assert/strict';
import {DraftController,DraftControllers,validateOwnedDraft} from '../web/draft-controller.mjs';
const captured=()=>({version:1,id:'d',kind:'draft',role:'answer',payload:{id:'d',revision:0,status:'draft',form:{version:1,schema:{type:'object',properties:{amount:{type:'string'},enabled:{type:'boolean'},threshold:{type:'integer'},note:{type:'string'}}}},values:{amount:'90071992547409.93',enabled:false,threshold:0,note:null}}});
const fixture=request=>new DraftController({captured:captured(),request,validate:value=>validateOwnedDraft(value,captured(),{resolve(){}})});
test('failed validation retains local edits and reload requires an explicit restore or discard',async()=>{
 let server=captured();const controller=fixture(async body=>{if(body)throw new Error('Connection lost before delivery');return structuredClone(server);});
 await controller.action();controller.change({...controller.snapshot().values,amount:'90071992547409.96'});
 await controller.action('validate');assert.equal(controller.snapshot().loaded,false);assert.equal(controller.snapshot().values.amount,'90071992547409.96');
 await controller.action();assert.equal(controller.snapshot().recovery.amount,'90071992547409.96');assert.equal(controller.snapshot().values.amount,'90071992547409.93');
 await assert.rejects(controller.action('commit'),/resolve/);
 controller.restore();assert.equal(controller.snapshot().values.amount,'90071992547409.96');assert.equal(controller.snapshot().editing,true);
 await controller.action();controller.discard();assert.equal(controller.snapshot().recovery,null);assert.equal(controller.snapshot().values.amount,'90071992547409.93');
});
test('lost response after accepted validation recovers the exact authoritative review',async()=>{
 let server=captured();const controller=fixture(async body=>{if(body){server={...server,payload:{...server.payload,status:'validated',revision:1,values:structuredClone(body.values)}};throw new Error('Acknowledgement lost');}return structuredClone(server);});
 await controller.action();controller.change({...controller.snapshot().values,amount:'90071992547409.96'});
 await controller.action('validate');await controller.action();
 const state=controller.snapshot();assert.equal(state.current.payload.status,'validated');assert.equal(state.recovery,null);assert.equal(state.values.amount,'90071992547409.96');assert.equal(state.values.enabled,false);assert.equal(state.values.threshold,0);assert.equal(state.values.note,null);
});
test('fresh terminal state preserves a different local proposal without enabling stale confirmation',async()=>{
 let server=captured();const controller=fixture(async()=>structuredClone(server));await controller.action();controller.change({...controller.snapshot().values,amount:'90071992547409.99'});
 server.payload.status='committed';await controller.action();controller.restore();
 assert.equal(controller.snapshot().current.payload.status,'committed');assert.equal(controller.snapshot().values.amount,'90071992547409.93');assert.equal(controller.snapshot().recovery.amount,'90071992547409.99');
 await assert.rejects(controller.action('commit'),/resolve/);
});
test('owned reads reject context and mismatched IDs, and stale async reads cannot overwrite a reactivated view',async()=>{
 for(const changed of [{role:'context'},{kind:'analysis'},{payload:{...captured().payload,id:'different'}}])assert.throws(()=>validateOwnedDraft({...captured(),...changed},captured(),{resolve(){}}),/Unexpected/);
 assert.doesNotThrow(()=>validateOwnedDraft({...captured(),id:'fresh-read'},captured(),{resolve(){}}));
 let release,calls=0;const old=new Promise(resolve=>{release=resolve;});const latest=captured();latest.payload.revision=2;
 const controller=fixture(()=>++calls===1?old:Promise.resolve(latest));const initial=controller.action();controller.dispose();controller.activate();await controller.action();release(captured());await initial;
 assert.equal(controller.snapshot().current.payload.revision,2);assert.equal(controller.snapshot().busy,false);
});

test('restoring local edits preserves concurrent server changes to untouched fields',async()=>{
 let server=captured();const controller=fixture(async()=>structuredClone(server));await controller.action();
 controller.change({...controller.snapshot().values,amount:'90071992547409.96'});
 server.payload.values.enabled=true;server.payload.revision=1;
 await controller.action();assert.equal(controller.snapshot().recovery.enabled,true);
 controller.restore();assert.equal(controller.snapshot().values.amount,'90071992547409.96');assert.equal(controller.snapshot().values.enabled,true);
});
test('discard during an in-flight refresh cannot resurrect a rejected proposal',async()=>{
 let deferred=false,release;const server=captured();const controller=fixture(()=>deferred?new Promise(resolve=>{release=resolve;}):Promise.resolve(structuredClone(server)));
 await controller.action();controller.change({...controller.snapshot().values,amount:'12'});await controller.action();
 deferred=true;const reload=controller.action();controller.discard();release(structuredClone(server));await reload;
 assert.equal(controller.snapshot().recovery,null);assert.deepEqual(controller.snapshot().values,server.payload.values);
});
test('removed or structurally changed fields remain readable but cannot be restored into the new form',async()=>{
 for (const change of ['removed','object']) {
  let server=captured();const controller=fixture(async()=>structuredClone(server));await controller.action();controller.change({...controller.snapshot().values,amount:'12'});
  if(change==='removed'){delete server.payload.form.schema.properties.amount;delete server.payload.values.amount;}
  else {server.payload.form.schema.properties.amount={type:'object',properties:{value:{type:'string'}}};server.payload.values.amount={value:'10'};}
  server.payload.revision=1;await controller.action();assert.equal(controller.snapshot().recoveryCompatible,false);
  controller.restore();assert.equal(controller.snapshot().recovery.amount,'12');assert.deepEqual(controller.snapshot().values,server.payload.values);
  controller.discard();assert.equal(controller.snapshot().recovery,null);assert.deepEqual(controller.snapshot().values,server.payload.values);
 }
});

test('layout remounts reuse conversation-owned edits, recovery and an in-flight action',async()=>{
 let release;let hold=false;let server=captured();
 const pool=new DraftControllers();
 const options={captured:captured(),request:body=>hold?new Promise(resolve=>{release=resolve;}):Promise.resolve(structuredClone(server)),validate:value=>validateOwnedDraft(value,captured(),{resolve(){}})};
 const first=pool.get('d',options);await first.action();first.change({...first.snapshot().values,amount:'90071992547409.99'});
 hold=true;const pending=first.action('validate');
 const fallback=pool.get('d',{...options,request:()=>assert.fail('Layout must not replace the controller')});
 assert.equal(fallback,first);assert.equal(fallback.snapshot().busy,true);
 const saved=captured();saved.payload.revision=1;saved.payload.status='validated';saved.payload.values.amount='90071992547409.99';server=saved;release(saved);await pending;
 assert.equal(fallback.snapshot().values.amount,'90071992547409.99');
 hold=false;await fallback.action();assert.equal(fallback.snapshot().recovery,null);
 fallback.change({...fallback.snapshot().values,amount:'12'});await fallback.action();
 assert.equal(pool.get('d',options).snapshot().recovery.amount,'12');
 pool.dispose();
});
test('conversation disposal invalidates pending reads and separate owners do not share controllers',async()=>{
 let release;
 const pool=new DraftControllers();const first=pool.get('d',{captured:captured(),request:()=>new Promise(resolve=>{release=resolve;}),validate(){}});
 const pending=first.action();pool.dispose();release({...captured(),payload:{...captured().payload,revision:99}});await pending;
 assert.equal(first.snapshot().current.payload.revision,0);
 const other=new DraftControllers().get('d',{captured:captured(),request:async()=>captured(),validate(){}});
 assert.notEqual(first,other);assert.equal(other.snapshot().seen,false);
});

test('an older owned read cannot replace a newer revision or erase a local proposal',async()=>{
 let server=captured();server.payload.revision=2;
 const controller=fixture(async()=>structuredClone(server));await controller.action();
 controller.change({...controller.snapshot().values,amount:'90071992547409.99'});
 server.payload.revision=1;await controller.action();
 assert.equal(controller.snapshot().loaded,false);assert.equal(controller.snapshot().current.payload.revision,2);
 assert.equal(controller.snapshot().values.amount,'90071992547409.99');
 server.payload.revision=3;await controller.action();
 assert.equal(controller.snapshot().recovery.amount,'90071992547409.99');
});
