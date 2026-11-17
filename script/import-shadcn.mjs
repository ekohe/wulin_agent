// Reproducible adaptation of checked-in MIT registry snapshots, not a runtime fetch.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {transform} from '../spec/dummy/node_modules/esbuild/lib/main.js';
const target='app/javascript/wulin_agent/ui/shadcn';
await mkdir(target,{recursive:true});
const provenance=[];
for(const name of ['button','input','card','badge','tabs','dialog','select']) {
 const raw=await readFile(`script/shadcn/${name}.json`,'utf8');
 const item=JSON.parse(raw);
 let {code}=await transform(item.files[0].content,{loader:'tsx',jsx:'preserve',target:'esnext',format:'esm'});
 code=code.replaceAll('@/lib/utils','../utils');
 // Preserve the host's contrast-tested filled hover colors.
 code=code.replace(/bg-primary\/(80|90)/g, 'bg-primary-hover').replace(/bg-destructive\/(80|90)/g, 'bg-destructive-hover');
 code=code.replace(/\[--([^\]]+)\]/g, '[var(--$1)]');
 code=code.replace(/"([^"\\]*(?:\\.[^"\\]*)*)"/g,(literal)=>{
   const value=JSON.parse(literal);
   if(value==='use client'||value.startsWith('@')||value.startsWith('.')||value==='class-variance-authority'||value==='lucide-react')return literal;
   if(!/\s/.test(value)&&!/^(-?[a-z]+-|\[)/.test(value))return literal;
   const classes=value.trim().split(/\s+/).filter(token=>!/(^|:)(animate-in|animate-out|fade-|zoom-|slide-)/.test(token));
   return JSON.stringify(classes.map(token=>`wui:${token}`).join(' '));
 });
 if(name==='button') {
   code=code.replace('wui:gap-2 ', 'wui:gap-[var(--wulin-agent-icon-label-gap)] ');
   code=code.replace('wui:[&_svg]:size-4', 'wui:[&_svg]:size-[var(--wulin-agent-action-icon-size)]');
   code=code.replace('default: "wui:h-9 wui:px-4 wui:py-2"', 'md: "wui:min-h-[var(--wulin-agent-control-height)] wui:h-auto wui:px-3 wui:py-2"');
   code=code.replace('sm: "wui:h-8 wui:rounded-md wui:px-3 wui:text-xs"', 'sm: "wui:min-h-[var(--wulin-agent-action-height)] wui:h-auto wui:px-2 wui:py-1 wui:text-[length:var(--wulin-agent-type-small)]"');
   code=code.replace('size: "default"', 'size: "md"');
 }
 if(name==='input'||name==='select') {
   code=code.replaceAll('wui:h-9', 'wui:min-h-[var(--wulin-agent-control-height)] wui:h-auto');
 }
 if(name==='card') {
   code=code.replace('({ className, ...props }, ref)', '({ className, as: Component = "div", ...props }, ref)');
   code=code.replace('<div','<Component');
 }
 if(['dialog','select'].includes(name)) {
   code='import {usePortalContainer} from "../theme";\n'+code;
   // All overlay content stays in the receiving theme/root, never document.body.
   code=code.replace(/<DialogPortal>/g,'<DialogPortal container={usePortalContainer()}>');
   code=code.replace(/<SelectPrimitive.Portal>/g,'<SelectPrimitive.Portal container={usePortalContainer()}>');
 }
 await writeFile(`${target}/${name}.jsx`,`// Adapted from shadcn/ui (MIT). See ../NOTICE.md.\n${code}`);
 provenance.push({name,url:`https://ui.shadcn.com/r/styles/new-york/${name}.json`,sha256:createHash('sha256').update(raw).digest('hex')});
}
await writeFile('script/shadcn/provenance.json',JSON.stringify(provenance,null,2)+'\n');
