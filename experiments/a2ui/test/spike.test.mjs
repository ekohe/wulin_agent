import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {Bridge,Surface,Sources,CATALOG} from '../artifacts/bridge.mjs';
import {analysis,draft,FixtureService,initialMessages} from '../fixture.mjs';
function setup(){
 const sources=new Sources();const service=new FixtureService();
 sources.put('analysis',analysis);sources.put('draft',draft,{values:draft.payload.values,loaded:true,busy:false});
 const bridge=new Bridge({sources,handleAction:async({sourceId,intent,entry})=>{
  const result=await service.act(intent,{revision:entry.envelope.payload.revision,values:entry.controls.values});
  sources.put(sourceId,result,{values:result.payload.values,loaded:true,busy:false});
 }});
 initialMessages(CATALOG).forEach(m=>bridge.receive(m));return{sources,service,bridge};
}
test('official processor accepts the version 1 catalog and captured facts',()=>{
 const {bridge,sources}=setup();assert.ok(bridge.processor.getSurface('answer'));assert.match(sources.text(),/Others/);assert.match(sources.text(),/90071992547409.93/);
 bridge.dispose();
});
test('existing views mount and note updates retain chart and unsaved form state',async()=>{
 const {bridge,sources}=setup();const container=document.createElement('div');document.body.append(container);const root=createRoot(container);
 await act(async()=>root.render(React.createElement(Surface,{bridge,id:'answer'})));
 assert.match(container.textContent,/Authorized quantity share/);assert.ok(container.querySelector('input'));
 assert.equal(bridge.mounts.analysis,1);assert.equal(bridge.mounts.draft,1);
 await act(async()=>{sources.edit('draft',{values:{...draft.payload.values,amount:'90071992547409.96'}});bridge.receive({version:'1.0',updateDataModel:{surfaceId:'answer',path:'/note',value:'New supporting notes'}});});
 assert.match(container.textContent,/New supporting notes/);assert.equal(bridge.mounts.analysis,1);assert.equal(bridge.unmounts.analysis||0,0);
 assert.ok([...container.querySelectorAll('input')].some(e=>e.value==='90071992547409.96'));
 await act(async()=>root.unmount());bridge.dispose();container.remove();
});
test('a surface arriving after initial render appears without replacing other results',async()=>{
 const {bridge}=setup();bridge.receive({version:'1.0',deleteSurface:{surfaceId:'answer'}});
 const container=document.createElement('div');document.body.append(container);const root=createRoot(container);
 await act(async()=>root.render(React.createElement(Surface,{bridge,id:'answer'})));assert.match(container.textContent,/No surface/);
 await act(async()=>initialMessages(CATALOG).forEach(m=>bridge.receive(m)));
 assert.match(container.textContent,/Authorized quantity share/);
 await act(async()=>root.unmount());bridge.dispose();container.remove();
});
test('shared form sends a real A2UI action; validation does not write; confirmation does',async()=>{
 const {bridge,sources,service}=setup();const container=document.createElement('div');document.body.append(container);const root=createRoot(container);
 await act(async()=>root.render(React.createElement(Surface,{bridge,id:'answer'})));
 await act(async()=>sources.edit('draft',{values:{...draft.payload.values,amount:'90071992547409.96',threshold:4}}));
 const button=name=>[...container.querySelectorAll('button')].find(e=>e.textContent===name);
 await act(async()=>button('Validate and preview').click());
 assert.equal(service.writes,0);assert.equal(service.record.amount,'90071992547409.93');
 assert.match(container.textContent,/90,071,992,547,409.96/);assert.ok(button('Confirm changes'));
 await act(async()=>button('Confirm changes').click());
 assert.equal(service.writes,1);assert.equal(service.record.amount,'90071992547409.96');assert.equal(service.record.enabled,false);assert.equal(service.record.note,null);
 await service.act('commit',{revision:service.current.payload.revision,values:service.current.payload.values});assert.equal(service.writes,1);
 await act(async()=>root.unmount());bridge.dispose();container.remove();
});
test('protocol null deletion cannot change business null, false, zero or exact amounts',()=>{
 const {bridge,sources}=setup();
 bridge.receive({version:'1.0',updateDataModel:{surfaceId:'answer',path:'/note',value:null}});
 assert.equal(bridge.processor.getSurface('answer').dataModel.get('/note'),undefined);
 const values=sources.get('draft').envelope.payload.values;
 assert.equal(values.threshold,0);assert.equal(values.enabled,false);assert.ok(Object.hasOwn(values,'note'));assert.equal(values.note,null);assert.equal(values.amount,'90071992547409.93');
 assert.ok(Object.isFrozen(values));bridge.dispose();
});
test('unknown source and context are refused before the processor owns an answer',()=>{
 for(const context of [false,true]){
  const {bridge,sources}=setup();
  if(context)sources.put('context',{...analysis,role:'context'});
  assert.throws(()=>bridge.receive({version:'1.0',updateComponents:{surfaceId:'answer',components:[{id:'analysis',component:'Analysis',sourceId:context?'context':'missing'}]}}),/Unknown|Context/);
  bridge.dispose();
 }
});
test('unregistered components, catalogs, functions and unsupported versions fail visibly',async()=>{
 const invalid=[
  {version:'1.0',updateComponents:{surfaceId:'answer',components:[{id:'note',component:'ExecuteJavaScript',code:'not executed'}]}},
  {version:'1.0',createSurface:{surfaceId:'remote',catalogId:'https://untrusted.invalid/catalog.json'}},
  {version:'1.0',callRendererFunction:{functionCallId:'x',surfaceId:'answer',call:{call:'commit',args:{}}}},
  {version:'v0.9',updateDataModel:{surfaceId:'answer',path:'/note',value:'wrong version'}},
 ];
 for(const message of invalid){
  const {bridge,sources}=setup();assert.throws(()=>bridge.receive(message));assert.ok(bridge.error);
  const container=document.createElement('div');const root=createRoot(container);
  await act(async()=>root.render(React.createElement(Surface,{bridge,id:'answer'})));
  assert.match(container.textContent,/UI unavailable/);assert.match(container.textContent,/Authorized quantity share/);assert.match(container.textContent,/90071992547409.93/);
  await act(async()=>root.unmount());bridge.dispose();
 }
});
test('expired host scope refuses old updates and removes the active surface',async()=>{
 const {bridge,sources}=setup();const container=document.createElement('div');const root=createRoot(container);
 await act(async()=>root.render(React.createElement(Surface,{bridge,id:'answer'})));
 await act(async()=>bridge.dispose());assert.match(container.textContent,/Host scope ended/);assert.doesNotMatch(container.textContent,/Authorized quantity/);
 assert.throws(()=>bridge.receive(initialMessages(CATALOG)[0]),/Expired/);assert.throws(()=>sources.edit('draft',{loaded:true}),/Expired/);await act(async()=>root.unmount());
});
test('stale or changed confirmation cannot write the fixture record',async()=>{
 const service=new FixtureService();const original=structuredClone(service.current.payload);
 await assert.rejects(()=>service.act('commit',{revision:0,values:original.values}),/validated/);
 const review=await service.act('validate',{revision:0,values:{...original.values,amount:'90071992547409.96'}});
 await assert.rejects(()=>service.act('commit',{revision:0,values:review.payload.values}),/Revision/);
 await assert.rejects(()=>service.act('commit',{revision:review.payload.revision,values:{...review.payload.values,enabled:true}}),/validated/);
 assert.equal(service.writes,0);assert.equal(service.record.amount,original.values.amount);
});
test('wire props cannot supply callbacks or replacement analytical values',()=>{
 const {bridge,sources}=setup();
 assert.throws(()=>bridge.receive({version:'1.0',updateComponents:{surfaceId:'answer',components:[{id:'analysis',component:'Analysis',sourceId:'analysis',values:[999],onAction:'commit'}]}}));
 assert.equal(sources.answer('analysis').envelope.payload.dataset.total,17);bridge.dispose();
});
