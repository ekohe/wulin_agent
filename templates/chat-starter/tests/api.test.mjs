import test from 'node:test';
import assert from 'node:assert/strict';
import {api} from '../web/api.mjs';
import {restoreConversation} from '../web/conversation-session.mjs';
test('non-JSON errors retain HTTP status for missing and denied history',async t=>{
 const original=globalThis.fetch;t.after(()=>{globalThis.fetch=original;});
 for (const status of [404,403,503]) {
  globalThis.fetch=async()=>new Response('<html>Gateway error</html>',{status});
  await assert.rejects(api('/history'),e=>e.status===status && e.message===`HTTP ${status}`);
 }
 globalThis.fetch=async()=>new Response('',{status:404});
 const store={getItem:()=> 'old',setItem(){}};
 assert.equal((await restoreConversation({storage:store,read:()=>api('/history'),create:async()=>({id:'new'})})).id,'new');
 globalThis.fetch=async()=>new Response('Denied',{status:403});
 await assert.rejects(restoreConversation({storage:store,read:()=>api('/history'),create:async()=>assert.fail()}),e=>e.status===403);
 globalThis.fetch=async()=>new Response('not json',{status:200});await assert.rejects(api('/history'),/Unsupported/);
});
