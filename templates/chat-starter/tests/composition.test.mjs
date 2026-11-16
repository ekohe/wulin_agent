import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {selectComposition} from '../web/composition.mjs';
import {presentationState} from '@wulin/response-ui/core';
import {LIBRARY_ID} from '@wulin/response-ui/openui-contract';
const analysis = JSON.parse(readFileSync(new URL('../examples/demo-data.json', import.meta.url))).analysis;
const fact = {...analysis, id: 'fact'};
const layout = (ui = 'root = Stack([Card("Overview", [Analysis("fact")])])', sources = {fact: fact.payload}) => ({
  version: 1, id: 'layout', kind: 'openui', role: 'context', payload: {display: 'openui', version: 1, library: LIBRARY_ID, ui, sources},
});
test('layouts use same-turn source identities; legacy answers and invalid layouts stay available', () => {
  assert.equal(selectComposition([fact]), null);
  assert.equal(selectComposition([fact, layout()]).inspection.valid, true);
  assert.equal(selectComposition([layout()]), null);
  const failed = layout();
  assert.equal(selectComposition([fact, failed], new Set([failed.payload])), null);
  assert.equal(selectComposition([fact, layout('root = Stack([DataTable("other")])')]), null);
  assert.equal(selectComposition([fact, layout(undefined, {fact: {...fact.payload, title: 'Rewritten'}})]), null);
  assert.equal(selectComposition([fact, {...layout(), payload: {...layout().payload, library: 'future'}}]), null);
});
test('host source checks survive numeric replay normalization and layout errors cannot hide sources', () => {
  const old = structuredClone(fact);
  old.payload.dataset.total = String(old.payload.dataset.total);
  const rendered = selectComposition([old, layout(undefined, {fact: old.payload})]);
  assert.ok(rendered);
  assert.equal(typeof rendered.result.sources.fact.dataset.total, 'number');
  assert.equal(old.payload.dataset.total, String(fact.payload.dataset.total));
  assert.equal(selectComposition([fact, layout('root = Stack([Text("No data")])')]), null);
  assert.equal(selectComposition([fact, layout('root = Stack([Analysis("fact")])\nx = Mutation("write", {})')]), null);
});

test('historical JSON member ordering does not change trusted source identity',()=>{
 const reordered=Object.fromEntries(Object.entries(fact.payload).toReversed());
 assert.ok(selectComposition([fact,layout(undefined,{fact:reordered})]));
 const changed=structuredClone(reordered);changed.dataset.rows[0].value+=1;
 assert.equal(selectComposition([fact,layout(undefined,{fact:changed})]),null);
});

test('unknown envelope versions, kind mismatches and malformed history cannot become trusted layout sources',()=>{
 for(const value of [{...fact,version:999},{...fact,kind:'draft'},{...fact,extra:'unsupported'}]) {
  assert.equal(selectComposition([value,layout()]),null);
 }
 assert.equal(selectComposition([null,{version:1,id:'broken',kind:'analysis',role:'answer',payload:null},layout()]),null);
});

test('result and layout delivery stay deferred until terminal; missing or failed layouts recover sources', () => {
  const results = [fact];
  for (const next of [null, layout()]) {
    if (next) results.push(next);
    const composition = selectComposition(results);
    assert.equal(presentationState({enabled: true, pending: true, composition}).showUncomposed, false);
    assert.equal(presentationState({enabled: true, pending: true, composition}).composition, null);
  }
  assert.equal(presentationState({enabled: true, pending: false, composition: selectComposition(results)}).phase, 'composed');
  for (const status of ['completed', 'cancelled', 'failed', 'interrupted']) {
    const composition = selectComposition(results, new Set([results.at(-1).payload]));
    const state = presentationState({enabled: true, pending: !status, composition});
    assert.equal(state.phase, 'fallback');
    assert.equal(state.showUncomposed, true);
  }
});

test('renderer failure restores canonical results instead of resurrecting an older layout; retry snapshots remain eligible', () => {
  const previous = {...layout(), id: 'previous'};
  const latest = layout();
  assert.equal(selectComposition([fact, previous, latest], new Set([latest.payload])), null);
  const corrected = {...latest, payload: {...latest.payload, ui: 'root = Stack([Analysis("fact")])'}};
  assert.equal(selectComposition([fact, previous, corrected], new Set([latest.payload])).snapshot, corrected.payload);
});

test('historical exact numeric encodings compare after the shared read adapter without weakening source checks', () => {
  const historical = structuredClone(fact.payload);
  historical.dataset.total = String(historical.dataset.total);
  historical.dataset.rows = historical.dataset.rows.map(row => ({...row, value: String(row.value)}));
  assert.ok(selectComposition([fact, layout(undefined, {fact: historical})]));
  const changed = structuredClone(historical);
  changed.dataset.rows[0].value = String(Number(changed.dataset.rows[0].value) + 1);
  assert.equal(selectComposition([fact, layout(undefined, {fact: changed})]), null);
});
