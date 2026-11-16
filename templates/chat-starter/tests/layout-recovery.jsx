// Browser-only fault fixture; production builds never import it.
import React, {createContext, useContext, useMemo, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {ResponseSurface} from '@wulin/response-ui';
import {ResultSourcesContext} from '@wulin/response-ui/openui';
import {LIBRARY_ID} from '@wulin/response-ui/openui-contract';
import {createResultRegistry, isEditDraft, resultText} from '@wulin/response-ui/core';
import {DraftResult, DraftStateProvider} from '../web/DraftResult.jsx';
import {TurnResults} from '../web/TurnResults.jsx';
import '@wulin/response-ui/styles.css';

const draft = {display: 'edit_draft', version: 1, id: 'probe', title: 'Recovery test', status: 'draft', revision: 0,
  changes: [], field_errors: {}, values: {amount: '90071992547409.99', note: null},
  form: {version: 1, schema: {type: 'object', properties: {amount: {type: 'string', format: 'decimal'}, note: {type: 'string', title: 'Note'}}}}};
const captured = {version: 1, id: 'capture', kind: 'draft', role: 'answer', payload: draft};
const registry = createResultRegistry({draft: {validate: isEditDraft, toText: resultText}});
const path = '/api/conversations/probe/drafts/probe';
globalThis.fetch = async (url, options) => {
  if (url !== path || (options.method || 'GET') !== 'GET') throw new Error('This fixture permits owned reads only');
  return new Response(JSON.stringify(captured), {headers: {'Content-Type': 'application/json'}});
};
const Failure = createContext(false);
function FixtureDraft({captured}) {
  const broken = useContext(Failure);
  const sources = useContext(ResultSourcesContext);
  if (broken && Object.keys(sources).length) throw new Error('Intentional composed-view failure');
  return <DraftResult captured={captured} conversation="probe" registry={registry} />;
}
function Probe() {
  const [broken, setBroken] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState('completed');
  const [includeLayout, setIncludeLayout] = useState(true);
  const [deliveryFailed, setDeliveryFailed] = useState(false);
  const layout = useMemo(() => ({version: 1, id: 'layout', kind: 'openui', role: 'context', payload: {
    display: 'openui', version: 1, library: LIBRARY_ID, sources: {capture: draft},
    ui: attempt % 2 ? 'root = Stack([Card("Review", [DraftEditor("capture")])])' : 'root = Stack([DraftEditor("capture")])',
  }}), [attempt]);
  return <ResponseSurface><h1>Publication recovery fixture</h1>
    <button onClick={() => setBroken(true)}>Fail layout</button>
    <button onClick={() => { setBroken(false); setAttempt(value => value + 1); setIncludeLayout(true); setStatus('completed'); setDeliveryFailed(false); }}>Retry layout</button>
    <button onClick={() => { setStatus(null); setIncludeLayout(false); setDeliveryFailed(false); }}>Begin retry</button>
    <button onClick={() => setStatus('cancelled')}>Cancel retry</button>
    <button onClick={() => setDeliveryFailed(true)}>Disconnect</button>
    <DraftStateProvider conversation="probe"><Failure.Provider value={broken}>
      <TurnResults turn={{id: 'probe', results: includeLayout ? [captured, layout] : [captured], status}} deliveryFailed={deliveryFailed}
        followUp={() => {}} renderResult={source => <FixtureDraft captured={source} />} />
    </Failure.Provider></DraftStateProvider>
  </ResponseSurface>;
}
createRoot(document.getElementById('app')).render(<Probe />);
