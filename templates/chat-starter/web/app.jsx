import React, {useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {AnalysisResult, RichText, ResponseSurface} from '@wulin/response-ui';
import {createResultRegistry, referenceBindings, isValueReferenceSet, isAnalysisResult, isEditDraft, resultText} from '@wulin/response-ui/core';
import {applyEvents} from './events.mjs';
import '@wulin/response-ui/styles.css';
import './host.css';
import {api} from './api.mjs';
import {Composer} from './Composer.jsx';
import {DraftResult} from './DraftResult.jsx';
import {restoreConversation} from './conversation-session.mjs';

const registry = createResultRegistry({
  analysis: {validate: isAnalysisResult, toText: resultText},
  draft: {validate: isEditDraft, toText: resultText},
  value_references: {validate: isValueReferenceSet, toText: () => { throw new Error('References are not a standalone answer'); }},
});
const unsupportedResult = <p role="alert">This result version is unsupported by this host.</p>;
function Result({envelope, conversation, operation}) {
  try { registry.resolve(envelope); } catch { return unsupportedResult; }
  if (envelope.role !== 'answer') return null;
  return envelope.kind === 'analysis' ? <AnalysisResult result={envelope.payload}/> : envelope.kind === 'draft' ? <DraftResult captured={envelope} conversation={conversation} registry={registry} operation={operation}/> : unsupportedResult;
}
function App() {
  const [state, setState] = useState({id: '', cursor: 0, turns: []});
  const [error, setError] = useState('');
  const [configured, setConfigured] = useState(null);
  const live = useRef(state); live.current = state;
  useEffect(() => {
    let active = true, timer;
    async function poll() {
      try {
        const snapshot = live.current;
        const {events} = await api(`/api/conversations/${snapshot.id}/events?after=${snapshot.cursor}`);
        if (!active) return;
        const next = applyEvents(snapshot, events);
        live.current = next; setState(next); setError('');
      } catch (exception) { if (active) setError(exception.message); }
      if (active) timer = setTimeout(poll, 250);
    }
    (async () => {
      try {
        const config = await api('/api/config');
        const restored = await restoreConversation({storage: localStorage,
          read: id => api(`/api/conversations/${id}/events?after=0`), create: () => api('/api/conversations', {})});
        if (!active) return;
        setConfigured(config.configured); setError(restored.warning);
        live.current = applyEvents({id: restored.id, cursor: 0, turns: []}, restored.events);
        setState(live.current);
        poll();
      } catch (exception) { if (active) setError(exception.message); }
    })();
    return () => { active = false; clearTimeout(timer); };
  }, []);
  return <ResponseSurface className="chat-host">
    <header><h1>Chat workspace</h1><p>Development host · shared chart and form components</p></header>
    {configured === false && <p role="status">Configure the server model endpoint to start a real agent conversation.</p>}
    <main aria-label="Conversation">{state.turns.map(turn => <article key={turn.id}>
      <p className="user-message">{turn.input}</p>
      <div className="assistant-results">{turn.results.map(result => <Result key={result.id} envelope={result} conversation={state.id} operation={(state.operations || []).filter(item => item.sourceId === result.payload?.id).at(-1)?.id}/>)}</div>
      {turn.text && (turn.results.some(result => result.role === 'answer')
        ? <details className="assistant-notes"><summary>Original agent notes</summary><RichText text={turn.text} valueReferences={referenceBindings(turn.results)}/></details>
        : <div className="assistant-notes"><RichText text={turn.text} valueReferences={referenceBindings(turn.results)}/></div>)}
      {turn.status && turn.status !== 'completed' && <p role="status">{turn.error || turn.status}</p>}
    </article>)}</main>
    {error && <p role="alert">{error}</p>}
    {state.id && <Composer conversation={state.id} turns={state.turns} enabled={configured}/>}
  </ResponseSurface>;
}
createRoot(document.getElementById('app')).render(<App/>);
