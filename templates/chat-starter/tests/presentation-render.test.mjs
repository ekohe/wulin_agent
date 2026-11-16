import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {LIBRARY_ID} from '@wulin/response-ui/openui-contract';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {join} from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const fact = JSON.parse(await readFile(new URL('../examples/demo-data.json', import.meta.url)));
const source = {...fact.analysis, id: 'fact'};
const layout = {version: 1, id: 'layout', kind: 'openui', role: 'context', payload: {
  display: 'openui', version: 1, library: LIBRARY_ID, sources: {fact: source.payload},
  ui: 'root = Stack([Analysis("fact")])',
}};

test('actual host rendering publishes one composed result and restores canonical fallback', async t => {
  const directory = await mkdtemp(join(root, 'node_modules/.presentation-test-'));
  t.after(() => rm(directory, {recursive: true, force: true}));
  const outfile = join(directory, 'render.mjs');
  await build({stdin: {contents: `
    import React from 'react';
    import {renderToStaticMarkup} from 'react-dom/server';
    import {TurnResults} from './web/TurnResults.jsx';
    export const render = (turn, openuiEnabled = true, deliveryFailed = false) => renderToStaticMarkup(
      <TurnResults turn={turn} openuiEnabled={openuiEnabled} deliveryFailed={deliveryFailed} followUp={() => {}}
        renderResult={result => <p data-canonical={result.id}>Canonical result</p>} />);
  `, resolveDir: root, loader: 'jsx'}, outfile, bundle: true, packages: 'external', platform: 'node', format: 'esm', jsx: 'automatic'});
  const {render} = await import(pathToFileURL(outfile));
  for (const results of [[source], [source, layout]]) {
    const pending = render({results, status: null});
    assert.doesNotMatch(pending, /Canonical result|Generated response/);
  }
  const completed = render({results: [source, layout], status: 'completed'});
  assert.equal((completed.match(/aria-label="Generated response"/g) || []).length, 1);
  assert.doesNotMatch(completed, /Canonical result/);
  for (const status of ['completed', 'failed', 'cancelled', 'interrupted']) {
    const fallback = render({results: [source, {...layout, payload: {...layout.payload, ui: 'root = Invalid()'}}], status});
    assert.match(fallback, /Canonical result/);
    assert.doesNotMatch(fallback, /Generated response/);
  }
  assert.match(render({results: [source, layout], status: null}, false), /Canonical result/);
  const interrupted = render({results: [source, layout], status: null}, true, true);
  assert.match(interrupted, /Canonical result/);
  assert.doesNotMatch(interrupted, /Generated response/);
  assert.match(interrupted, /<fieldset disabled/);
  assert.doesNotMatch(render({results: [source, layout], status: null}), /Canonical result|Generated response/);
});
