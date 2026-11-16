import React,{useState,useSyncExternalStore} from 'react';
import {createRoot} from 'react-dom/client';
import {Bridge,Surface,Sources,CATALOG} from './bridge.jsx';
import {analysis,draft,FixtureService,initialMessages} from './fixture.mjs';
import '@wulin/response-ui/styles.css';
import './host.css';

function createHost(){
 const sources=new Sources(),service=new FixtureService();
 sources.put('analysis',analysis);sources.put('draft',draft,{values:structuredClone(draft.payload.values),loaded:true,busy:false});
 const bridge=new Bridge({sources,handleAction:async({sourceId,intent,entry})=>{
   // Stand-in for an authorized host service. No callback or endpoint comes from UI JSON.
   const result=await service.act(intent,{revision:entry.envelope.payload.revision,values:entry.controls.values});
   sources.put(sourceId,result,{values:result.payload.values,loaded:true,busy:false,editing:false});
 }});
 initialMessages(CATALOG).forEach(m=>bridge.receive(m));return {sources,service,bridge};
}
function App(){
 const [host]=useState(createHost);const [notes,setNotes]=useState(0);
 const record=useSyncExternalStore(host.sources.subscribe,()=>JSON.stringify(host.service.record));
 return <main className="wulin-response-ui">
  <header><p>A2UI 1.0 feasibility experiment</p><h1>Shared chart and form</h1>
   <p>Official A2UI renderer · existing response-ui components · synthetic provider only</p></header>
  <nav aria-label="Protocol checks">
   <button onClick={()=>{const n=notes+1;setNotes(n);host.bridge.receive({version:'1.0',updateDataModel:{surfaceId:'answer',path:'/note',value:`Supporting notes update ${n}. The completed chart and edited fields retain identity.`}});}}>Stream supporting notes</button>
   <button onClick={()=>{try{host.bridge.receive({version:'1.0',updateComponents:{surfaceId:'answer',components:[{id:'note',component:'UnregisteredComponent'}]}});}catch{}}}>Check unsupported UI fallback</button>
  </nav>
  <Surface bridge={host.bridge} id="answer"/>
  <aside><h2>Provider state — not form input</h2><p role="status">Business writes: {host.service.writes}</p><pre>{record}</pre>
   <p>Validation leaves this state unchanged. Explicit confirmation updates it.</p></aside>
 </main>;
}
createRoot(document.getElementById('app')).render(<App/>);
