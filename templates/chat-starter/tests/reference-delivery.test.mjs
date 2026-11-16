import test from 'node:test';
import assert from 'node:assert/strict';
import {referenceBindings, valueReferenceText} from '@wulin/response-ui/core';
import {applyEvents} from '../web/events.mjs';

test('v1 prose and unsupported results remain literal while v2 references are scoped to their captured answer',()=>{
 const ref={id:'confirmed',source:{seq:2,eventType:'result',resultId:'source'},path:'/values/decimal',format:'decimal',value:'90071992547409.99',label:'Decimal',context:'Captured'};
 const result={version:1,id:'manifest',kind:'value_references',role:'context',payload:{version:1,references:[ref]}};
 const event=(seq,turnId,type,payload,version=1)=>({seq,turnId,type,payload,version,conversationId:'c',partId:type==='result'?payload.id:type});
 const oldText='ID 90071992547409.99; date 2027-02-01; `90071992547409.99`; literal [[value:confirmed]]';
 const old=applyEvents({id:'c',cursor:0,turns:[]},[
  event(1,'old','user','Legacy'),event(2,'old','result',{version:999,id:'source',kind:'draft'}),
  event(3,'old','text',oldText),event(4,'old','terminal',{status:'completed'}),
 ]);
 const next=applyEvents(old,[event(5,'new','user','Confirm',2),event(6,'new','result',result,2),event(7,'new','text','Amount: [[value:confirmed]]',2),event(8,'new','terminal',{status:'completed'},2)]);
 assert.equal(next.turns[0],old.turns[0]);assert.equal(next.turns[0].text,oldText);
 assert.equal(referenceBindings(next.turns[0].results),undefined);
 assert.equal(valueReferenceText(referenceBindings(next.turns[0].results),'confirmed'),null);
 assert.equal(valueReferenceText(referenceBindings(next.turns[1].results),'confirmed'),'90,071,992,547,409.99');
 assert.equal(next.turns[1].text,'Amount: [[value:confirmed]]');
 assert.equal(applyEvents(next,[event(8,'new','terminal',{status:'completed'},2)]),next);
});
