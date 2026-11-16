import {canConfirmDraft,sameFormValues} from '@wulin/response-ui/core';

// Synthetic provider fixture. It exercises the view/protocol seam, not production auth.
export const analysis={version:1,id:'aggregate-1',kind:'analysis',role:'answer',payload:{
  display:'analysis',version:1,title:'Authorized quantity share',
  dataset:{dimension:{name:'category',label:'Category',type:'nominal'},measure:{name:'quantity',label:'Quantity',precision:0,unit:'units',additive:true,partitioned:true},
    scope:{source:'fixture',source_label:'Synthetic authorized provider',coverage:'complete',description:'Fixture scope',summary:'All fixture categories'},
    rows:[{id:'a',label:'Group A',value:10},{id:'b',label:'Group B',value:5}],group_count:3,selection:{returned:2,limited:true},total:17,selected_total:15},
  presentation:{type:'donut',task:'composition',requested:'auto',reason:'task_default',composition:{basis:'matching_scope',denominator:17,parts:[
    {id:'a',label:'Group A',value:10,kind:'entity',share:10/17},{id:'b',label:'Group B',value:5,kind:'entity',share:5/17},{id:'__others__',label:'Others',value:2,kind:'remainder',share:2/17,group_count:1}]}},
  warnings:[],provenance:{version:1,kind:'server_tool',tool:'fixture_aggregate'},
}};
export const draft={version:1,id:'draft-result',kind:'draft',role:'answer',payload:{
  display:'edit_draft',version:1,id:'draft-1',title:'Review resource settings',revision:0,status:'draft',changes:[],field_errors:{},
  values:{threshold:0,enabled:false,amount:'90071992547409.93',note:null},
  form:{version:1,schema:{type:'object',properties:{threshold:{type:'integer',title:'Threshold'},enabled:{type:'boolean',title:'Enabled'},amount:{type:'string',format:'decimal',title:'Amount'},note:{type:'string',title:'Note'}},required:['threshold','enabled','amount']}}
}};
export class FixtureService {
  current=structuredClone(draft);record=structuredClone(draft.payload.values);writes=0;
  async act(intent,proposed){
    if(proposed.revision!==this.current.payload.revision)throw new Error('Revision conflict');
    if(intent==='commit' && this.current.payload.status==='committed'){
      if(!sameFormValues(proposed.values,this.current.payload.values))throw new Error('Committed values changed');
      return structuredClone(this.current);
    }
    let next=structuredClone(this.current.payload);
    if(intent==='save' || intent==='validate'){
      next.revision++;next.values=structuredClone(proposed.values);next.status=intent==='validate'?'validated':'draft';
      next.validated_revision=intent==='validate'?next.revision:null;
      next.changes=Object.entries(next.values).filter(([key,value])=>this.record[key]!==value).map(([field,after])=>({field,label:next.form.schema.properties[field].title||field,before:this.record[field],after}));
    }else if(intent==='commit'){
      if(!canConfirmDraft(this.current.payload,proposed.values))throw new Error('Confirmation requires the validated snapshot');
      if(this.current.payload.status!=='committed'){this.record=structuredClone(next.values);this.writes++;next.status='committed';}
    }else if(intent==='cancel'){next.status='cancelled';}
    else if(intent!==null)throw new Error('Unsupported intention');
    this.current={...this.current,payload:next};return structuredClone(this.current);
  }
}

export function initialMessages(catalogId,surfaceId='answer'){
  return [{version:'1.0',createSurface:{surfaceId,catalogId,components:[
    {id:'root',component:'Stack',children:['analysis','draft','note']},
    {id:'analysis',component:'Analysis',sourceId:'analysis'},
    {id:'draft',component:'Draft',sourceId:'draft'},
    {id:'note',component:'Note',text:{'@path':'/note'}},
  ],dataModel:{note:'Waiting for supporting notes.'}}}];
}
