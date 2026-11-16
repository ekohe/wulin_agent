import test from 'node:test';
import assert from 'node:assert/strict';
import {applyEvents} from '../web/events.mjs';
const initial = () => ({id:'c',cursor:0,turns:[]});
const event = (seq,type,payload) => ({version:1,conversationId:'c',turnId:'t',partId:type==='result'?payload.id:type,seq,type,payload});
test('replay is idempotent and notes preserve the captured result reference',()=>{
 const fact = {id:'result',version:1,kind:'analysis',role:'answer',payload:{}};
 const first=applyEvents(initial(),[event(1,'user','Inspect the sample'),event(2,'result',fact)]);
 const next=applyEvents(first,[event(2,'result',fact),event(3,'text','Supporting notes')]);
 assert.equal(next.turns[0].results[0],first.turns[0].results[0]);assert.equal(next.turns[0].results.length,1);
 assert.equal(first.turns[0].text,'');assert.equal(next.turns[0].text,'Supporting notes');
});
test('delivery gaps, wrong scope, duplicate result IDs and late events fail',()=>{
 assert.throws(()=>applyEvents(initial(),[event(2,'user','gap')]),/gap/);
 assert.throws(()=>applyEvents(initial(),[{...event(1,'user','wrong'),conversationId:'other'}]),/Unsupported/);
 const state=applyEvents(initial(),[event(1,'user','request'),event(2,'terminal',{status:'cancelled'})]);
 assert.throws(()=>applyEvents(state,[event(3,'text','late')]),/terminal/);
 const result={id:'same'};
 assert.throws(()=>applyEvents(initial(),[event(1,'user','request'),event(2,'result',result),event(3,'result',result)]),/Duplicate/);
});

test('malformed payloads and terminal rewrites are refused before state changes',()=>{
 const state=applyEvents(initial(),[event(1,'user','request')]);
 for (const bad of [event(2,'user','rewrite'),event(2,'text',{}),event(2,'terminal',{status:'made-up'}),
   {...event(2,'result',{id:'result'}),partId:'different'}]) {
   assert.throws(()=>applyEvents(state,[bad]));
   assert.equal(state.cursor,1); assert.equal(state.turns[0].input,'request');
 }
 const ended=applyEvents(state,[event(2,'terminal',{status:'completed'})]);
 assert.throws(()=>applyEvents(ended,[event(3,'terminal',{status:'cancelled'})]),/terminal/);
});

test('version 2 operation receipts coexist with immutable version 1 terminal turns',()=>{
 const state=applyEvents(initial(),[event(1,'user','request'),event(2,'terminal',{status:'completed'})]);
 const receipt={version:1,id:'receipt',action:'commit',sourceId:'draft',result:{version:1,id:'result',kind:'draft',role:'answer',payload:{id:'draft',status:'committed'}}};
 const operation={version:2,conversationId:'c',turnId:null,partId:'receipt',seq:3,type:'operation',payload:receipt};
 const next=applyEvents(state,[operation]);assert.equal(next.turns[0],state.turns[0]);assert.equal(next.operations[0],receipt);assert.equal(next.turns.length,1);
 assert.equal(applyEvents(next,[operation]),next);
 assert.throws(()=>applyEvents(state,[{...operation,payload:{...receipt,result:{...receipt.result,role:'context'}}}]),/Invalid host operation/);
});
