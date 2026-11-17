import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {RichText, ValueReference} from '../../packages/response-ui/src/index.js';
import {referenceBindings, valueReferenceText} from '../../packages/response-ui/src/valueReferences.js';
const ref=(value='90071992547409.99')=>({id:'balance',source:{seq:3,eventType:'operation',resultId:'draft'},path:'/values/a~1b',format:'decimal',value,label:'Value',context:'Confirmed'});
const manifest=reference=>({version:1,id:'manifest',kind:'value_references',role:'context',payload:{version:1,references:[reference]}});
const render=(text,envelopes=[])=>renderToStaticMarkup(createElement(RichText,{text,valueReferences:referenceBindings(envelopes)}));
test('only explicit markers format trusted values; matching IDs, dates, versions and raw numbers remain unchanged',()=>{
 const text='Known amount: **[[value:balance]]**. ID 90071992547409.99; date 2027-02-01; version 1234.56.78; raw 90071992547409.99.';
 const html=render(text,[manifest(ref())]);assert.match(html,/<strong><span[^>]*>90,071,992,547,409.99<\/span><\/strong>/);
 assert.match(html,/ID 90071992547409.99/);assert.match(html,/date 2027-02-01/);assert.match(html,/version 1234.56.78/);assert.match(html,/raw 90071992547409.99/);
 const sameYear=render('Date 2027-02-01; value [[value:balance]].',[manifest(ref('2027'))]);assert.match(sameYear,/Date 2027-02-01/);assert.match(sameYear,/>2,027<\/span>/);
});
test('inline/fenced code and link labels are literal, even when they contain a valid reference marker',()=>{
 const text='`[[value:balance]]` and `90071992547409.99`\n\n```json\n{"value":"[[value:balance]]","number":"90071992547409.99"}\n```\n\n[[[value:balance]]](https://example.com/90071992547409.99)';
 const html=render(text,[manifest(ref())]);assert.match(html,/<code>\[\[value:balance\]\]<\/code>/);assert.match(html,/<code>90071992547409.99<\/code>/);assert.match(html,/language-json/);assert.match(html,/https:\/\/example.com\/90071992547409.99/);assert.doesNotMatch(html,/90,071/);
});
test('references retain signs and all digits without floats and reuse the same controlled component',()=>{
 const reference=ref('-123456789012345678901234567890.99000'),bindings=referenceBindings([manifest(reference)]);
 const formatted='-123,456,789,012,345,678,901,234,567,890.99000';assert.equal(valueReferenceText(bindings,'balance'),formatted);
 assert.match(renderToStaticMarkup(createElement(ValueReference,{referenceId:'balance',bindings})),new RegExp(formatted.replace('.','\\.')));
 assert.equal(reference.value,'-123456789012345678901234567890.99000');
});
test('missing, malformed, unsupported and conflicting manifests fail closed without crashing old history',()=>{
 const good=manifest(ref());
 const bad=[{...good,version:2},{...good,role:'answer'},manifest({...ref(),format:'identifier'}),manifest({...ref(),value:90071992547409.99}),manifest({...ref(),id:42}),manifest({...ref(),value:'1.99\n'}),manifest({...ref(),source:{...ref().source,seq:true}}),{...good,payload:{version:1,references:{}}}];
 for(const item of bad)assert.match(render('[[value:balance]]',[item]),/Value unavailable/);
 assert.match(render('[[value:unknown]]',[good]),/Value unavailable/);
 assert.equal(valueReferenceText(referenceBindings([good,manifest(ref('1.99'))]),'balance'),null);
 const before=render('ID 90071992547409.99');render('[[value:balance]]',[good]);assert.equal(render('ID 90071992547409.99'),before);
 assert.equal(valueReferenceText(referenceBindings([good,good]),'balance'),'90,071,992,547,409.99');
 assert.equal(render('90071992547409.99'),'<div class="wulin-agent-markdown "><p>90071992547409.99</p></div>');
});
test('legacy Markdown without a reference contract remains literal, including marker-shaped text',()=>{
 const text='Literal [[value:balance]] and [[value:unknown]], date 2027-02-01.';
 assert.equal(referenceBindings([]),undefined);
 assert.equal(referenceBindings([{kind:'draft',version:999,payload:{changes:{bad:true}}}]),undefined);
 for (const results of [[],[{kind:'draft',version:999}]]) {
  const html=render(text,results);assert.match(html,/Literal \[\[value:balance\]\] and \[\[value:unknown\]\]/);assert.doesNotMatch(html,/Value unavailable/);
 }
 const empty={...manifest(ref()),payload:{version:1,references:[]}};
 assert.match(render('[[value:unknown]]',[empty]),/Value unavailable/);
});
test('Markdown escapes and entities cannot manufacture an explicit reference token',()=>{
 const results=[manifest(ref())];
 const literals=[String.raw`\[\[value:balance\]\]`,'&#91;&#91;value:balance&#93;&#93;',String.raw`[\[value:balance]]`,String.raw`[[value:balance]\]`,String.raw`[[value\:balance]]`,'[[value:bal&#97;nce]]'];
 for (const text of literals) {
  const html=render(text,results);assert.match(html,/\[\[value:balance\]\]/);assert.doesNotMatch(html,/90,071/);assert.doesNotMatch(html,/data-value-reference/);
 }
 assert.match(render(String.raw`\\[[value:balance]]`,results),/90,071,992,547,409.99/);
});
test('the Markdown construct composes with GFM, links, images and partial streaming syntax',()=>{
 const results=[manifest(ref())];
 assert.match(render('| Value |\n|---|\n| [[value:balance]] |',results),/90,071,992,547,409.99/);
 const link='[[[value:balance]]][target]\n\n[target]: https://example.com';
 assert.doesNotMatch(render(link,results),/90,071/);
 assert.doesNotMatch(render('![[[value:balance]]](https://example.com/image.png)',results),/90,071/);
 for(const text of ['[[value:bal','[[value:balance]',`[[value:${'a'.repeat(81)}]]`])assert.doesNotMatch(render(text,results),/data-value-reference/);
});
