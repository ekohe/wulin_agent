import React, {createContext, useContext, useEffect, useSyncExternalStore} from 'react';
import {z} from 'zod';
import {Catalog, MessageProcessor} from '@a2ui/web_core';
import {CommonSchemas} from '@a2ui/web_core/v1_0';
import {A2uiSurface, createComponentImplementation} from '@a2ui/react';
import {AnalysisResult, DraftPanel} from '@wulin/response-ui';
import {createResultRegistry, isAnalysisResult, isEditDraft, resultText} from '@wulin/response-ui/core';

export const CATALOG = 'https://schemas.example.invalid/response-ui/a2ui/1';
const Binding = createContext(null);
const registry = createResultRegistry({
  analysis: {validate:isAnalysisResult,toText:resultText},
  draft: {validate:isEditDraft,toText:resultText},
});
const freeze = value => {
  if (value && typeof value==='object') {Object.values(value).forEach(freeze);Object.freeze(value);}
  return value;
};

// Captured facts never live in the mutable protocol data model. Host controls
// and callbacks are obtained from this scoped store, not from model props.
export class Sources {
  entries=new Map(); listeners=new Set(); active=true;
  subscribe=listener=>{this.listeners.add(listener);return()=>this.listeners.delete(listener);};
  notify(){this.listeners.forEach(fn=>fn());}
  put(id,envelope,controls={}){
    if(!this.active)throw new Error('Expired source scope');
    registry.resolve(envelope);
    const copy=freeze(structuredClone(envelope));
    this.entries.set(id,{envelope:copy,controls});this.notify();
  }
  edit(id,patch){if(!this.active)throw new Error('Expired source scope');const entry=this.get(id);this.entries.set(id,{...entry,controls:{...entry.controls,...patch}});this.notify();}
  get(id,kind){const value=this.entries.get(id);if(!value || (kind && value.envelope.kind!==kind))throw new Error('Unknown or incompatible captured source');return value;}
  answer(id,kind){const value=this.get(id,kind);if(value.envelope.role!=='answer')throw new Error('Context is not an answer');return value;}
  text(){return [...this.entries.values()].filter(e=>e.envelope.role==='answer').map(e=>registry.exportText(e.envelope)).join('\n\n');}
}
function useSource(id,kind){
  const bridge=useContext(Binding);
  const entry=useSyncExternalStore(bridge.sources.subscribe,()=>bridge.sources.answer(id,kind));
  useEffect(()=>{bridge.mounts[id]=(bridge.mounts[id]||0)+1;return()=>{bridge.unmounts[id]=(bridge.unmounts[id]||0)+1;};},[bridge,id]);
  return {bridge,entry};
}
const Analysis = createComponentImplementation({name:'Analysis',schema:z.object({sourceId:z.string()}).strict()},({props})=>{
  const {entry}=useSource(props.sourceId,'analysis');
  return <AnalysisResult result={entry.envelope.payload}/>;
});
const Draft = createComponentImplementation({name:'Draft',schema:z.object({sourceId:z.string()}).strict()},({props,context})=>{
  const {bridge,entry}=useSource(props.sourceId,'draft');
  return <DraftPanel draft={entry.envelope.payload} {...entry.controls}
    onChange={values=>bridge.sources.edit(props.sourceId,{values})}
    onEdit={()=>bridge.sources.edit(props.sourceId,{editing:true})}
    onAction={intent=>context.dispatchAction({event:{name:'draftAction',context:{sourceId:props.sourceId,intent}}}).catch(error=>bridge.fail(error))}/>;
});
const Stack = createComponentImplementation({name:'Stack',schema:z.object({children:z.array(CommonSchemas.ComponentId)}).strict()},({props,buildChild})=><div className="spike-stack">{props.children.map(child=>buildChild(child))}</div>);
const Note = createComponentImplementation({name:'Note',schema:z.object({text:CommonSchemas.DynamicString}).strict()},({props})=><p data-testid="stream-note">{props.text}</p>);

export class Bridge {
  sources; processor; mounts={}; unmounts={}; error=''; active=true; revision=0; listeners=new Set();
  constructor({sources,handleAction}){
    this.sources=sources;
    this.processor=new MessageProcessor([new Catalog(CATALOG,'1.0',[Stack,Analysis,Draft,Note],[])],async event=>{
      if(!this.active)throw new Error('Expired host scope');
      if(event.name!=='draftAction')throw new Error('Unknown host action');
      const entry=this.sources.answer(event.context.sourceId,'draft');
      if(!['save','validate','commit','cancel',null].includes(event.context.intent))throw new Error('Unknown draft intention');
      await handleAction({sourceId:event.context.sourceId,intent:event.context.intent,entry});
    },{version:'1.0',validationConfig:{targetVersion:'1.0',allowUnknownElements:false,allowDanglingReferences:false,allowOrphanComponents:false,allowMissingRoot:false}});
  }
  subscribe=listener=>{this.listeners.add(listener);return()=>this.listeners.delete(listener);};
  changed(){this.revision++;this.listeners.forEach(fn=>fn());}
  fail(error){this.error=error.message;this.changed();}
  receive(message){
    if(!this.active)throw new Error('Expired host scope');
    try{
      if(message.version!=='1.0')throw new Error('Unsupported protocol version');
      const keys=Object.keys(message).filter(key=>key!=='version');
      if(keys.length!==1 || !['createSurface','updateComponents','updateDataModel','deleteSurface'].includes(keys[0]))throw new Error('Unsupported UI operation');
      const operation=message[keys[0]];
      if(operation.catalogId && operation.catalogId!==CATALOG)throw new Error('Unregistered catalog');
      for(const component of operation.components||[]){
        if(component['@catalogId'] && component['@catalogId']!==CATALOG)throw new Error('Unregistered catalog');
        if(['Analysis','Draft'].includes(component.component))this.sources.answer(component.sourceId,component.component==='Analysis'?'analysis':'draft');
      }
      this.processor.processMessages(message);
      this.changed();
    }catch(error){this.fail(error);throw error;}
  }
  dispose(){this.active=false;this.sources.active=false;this.processor.dispose();this.changed();}
}
export function Surface({bridge,id}){
  useSyncExternalStore(bridge.subscribe,()=>bridge.revision);
  if(!bridge.active)return <p role="status">Host scope ended.</p>;
  if(bridge.error)return <section role="alert"><p>UI unavailable: {bridge.error}</p><pre>{bridge.sources.text()}</pre></section>;
  const surface=bridge.processor.getSurface(id);
  return <Binding.Provider value={bridge}>{surface?<A2uiSurface surface={surface}/>:<p>No surface.</p>}</Binding.Provider>;
}
