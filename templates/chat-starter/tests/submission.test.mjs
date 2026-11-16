import test from 'node:test';
import assert from 'node:assert/strict';
import {Submission} from '../web/submission.mjs';
const storage = () => {const entries=new Map();return {getItem:key=>entries.get(key)||null,setItem:(key,value)=>entries.set(key,value),removeItem:key=>entries.delete(key)};};
const deferred = () => {let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
test('lost acknowledgement and reload retry retain identity and one server invocation',async()=>{
 const saved=storage(), accepted=new Map(), ids=[];
 const post=async body=>{ids.push(body.id);if(!accepted.has(body.id)){accepted.set(body.id,body.text);throw new Error('Response lost');}};
 const first=new Submission({conversation:'c',storage:saved,post,id:()=> 'stable'});
 await assert.rejects(first.submit('Create a draft'),/lost/);
 const reloaded=new Submission({conversation:'c',storage:saved,post,id:()=>{throw new Error('Must reuse pending ID');}});
 await reloaded.retry();assert.deepEqual(ids,['stable','stable']);assert.equal(accepted.size,1);
 reloaded.reconcile([{id:'stable',input:'Create a draft'}]);assert.equal(reloaded.snapshot().pending,null);assert.equal(reloaded.snapshot().error,'');
});
test('concurrent sends are coalesced and a late network error cannot undo event acknowledgement',async()=>{
 const pending=deferred();let count=0;
 const manager=new Submission({conversation:'c',storage:storage(),post:()=>{count++;return pending.promise;},id:()=> 'one'});
 const a=manager.submit('Message');assert.equal(manager.submit('Message'),a);
 await assert.rejects(manager.submit('Different message'),/Resolve/);
 await Promise.resolve();manager.reconcile([{id:'one',input:'Message'}]);pending.reject(new Error('Late transport error'));
 await a;assert.equal(count,1);assert.equal(manager.snapshot().error,'');assert.equal(manager.snapshot().pending,null);
});
test('definite rejection releases pending state; failed persistence never sends',async()=>{
 const manager=new Submission({conversation:'c',storage:storage(),post:async()=>{throw Object.assign(new Error('Rejected'),{status:422});},id:()=> 'rejected'});
 await assert.rejects(manager.submit('Message'),/Rejected/);assert.equal(manager.snapshot().pending,null);
 let sent=false;const denied=storage();denied.setItem=()=>{throw new Error('Storage unavailable');};
 const other=new Submission({conversation:'c',storage:denied,post:async()=>{sent=true;}});
 await assert.rejects(other.submit('Message'),/Storage/);assert.equal(other.snapshot().error,'Storage unavailable');assert.equal(sent,false);
});
test('invalid or inaccessible storage blocks sends without throwing or erasing pending identity',async()=>{
 for (const raw of ['{bad','null','false']) {
  const saved=storage();saved.setItem('response-chat-pending:c',raw);let sent=false;
  const manager=new Submission({conversation:'c',storage:saved,post:async()=>{sent=true;}});
  assert.equal(manager.snapshot().blocked,true);await assert.rejects(manager.submit('Message'));assert.equal(sent,false);
  assert.equal(saved.getItem('response-chat-pending:c'),raw);
  saved.removeItem('response-chat-pending:c');manager.reloadStorage();assert.equal(manager.snapshot().blocked,false);
 }
 const denied={getItem(){throw new Error('Denied');}};
 assert.doesNotThrow(()=>new Submission({conversation:'c',storage:denied,post:async()=>{}}));
});
test('failed acknowledgement cleanup retains the original pending identity until storage recovers',async()=>{
 const saved=storage();const manager=new Submission({conversation:'c',storage:saved,post:async()=>{},id:()=> 'stable'});
 await manager.submit('Message');const remove=saved.removeItem;saved.removeItem=()=>{throw new Error('Denied');};
 assert.doesNotThrow(()=>manager.reconcile([{id:'stable',input:'Message'}]));assert.equal(manager.snapshot().blocked,true);assert.equal(manager.snapshot().pending.id,'stable');
 saved.removeItem=remove;manager.reconcile([{id:'stable',input:'Message'}]);assert.equal(manager.snapshot().pending,null);assert.equal(manager.snapshot().blocked,false);
});
