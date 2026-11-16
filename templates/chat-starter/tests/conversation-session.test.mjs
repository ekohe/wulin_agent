import test from 'node:test';
import assert from 'node:assert/strict';
import {restoreConversation} from '../web/conversation-session.mjs';
const store=()=>{let id='existing';return {getItem:()=>id,setItem:(key,value)=>{id=value;}};};
test('transient restore failure keeps the known conversation and permits pending retry',async()=>{
 const result=await restoreConversation({storage:store(),read:async()=>{throw Object.assign(new Error('Offline'),{status:503});},create:async()=>{throw new Error('Must not replace known conversation');}});
 assert.equal(result.id,'existing');assert.deepEqual(result.events,[]);assert.match(result.warning,/retained/);
});
test('only a confirmed missing conversation is replaced; denied access stays denied',async()=>{
 const storage=store();const result=await restoreConversation({storage,read:async()=>{throw Object.assign(new Error('Missing'),{status:404});},create:async()=>({id:'new'})});
 assert.equal(result.id,'new');assert.equal(storage.getItem(),'new');
 await assert.rejects(restoreConversation({storage:store(),read:async()=>{throw Object.assign(new Error('Denied'),{status:403});},create:async()=>{throw new Error('Must not create');}}),/Denied/);
});
