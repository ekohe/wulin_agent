import React, {useEffect, useMemo, useRef, useState, useSyncExternalStore} from 'react';
import {Submission} from './submission.mjs';
import {api} from './api.mjs';

export function Composer({conversation, turns, enabled, suggestion}) {
  const [input, setInput] = useState('');
  const textarea = useRef(null);
  useEffect(() => { if (suggestion) { setInput(suggestion.text); textarea.current?.focus(); } }, [suggestion]);
  const [error, setError] = useState('');
  const manager = useMemo(() => new Submission({conversation, storage: {getItem: key => sessionStorage.getItem(key), setItem: (key, value) => sessionStorage.setItem(key, value), removeItem: key => sessionStorage.removeItem(key)},
    post: body => api(`/api/conversations/${conversation}/turns`, body)}), [conversation]);
  const state = useSyncExternalStore(manager.subscribe, manager.snapshot);
  const running = turns.find(turn => !turn.status);
  useEffect(() => { manager.reconcile(turns); }, [manager, turns]);
  // Submission owns delivery errors so event acknowledgements can clear them.
  const send = async event => {
    event.preventDefault(); setError(''); const text = input;
    try { await manager.submit(text); setInput(value => value === text ? '' : value); }
    catch {}
  };
  const retry = async () => {
    const text = state.pending.text; setError('');
    try { await manager.retry(); setInput(value => value === text ? '' : value); }
    catch {}
  };
  return <form className="composer" onSubmit={send}>
    {(error || state.error) && <p role="alert">{error || state.error}</p>}
    {state.blocked && <div><button type="button" onClick={() => manager.reloadStorage()}>Check message storage</button>
      <button type="button" onClick={async () => { try { const value = await api('/api/conversations', {}); localStorage.setItem('response-chat-conversation', value.id); location.reload(); } catch (exception) { setError(exception.message); } }}>Start a new conversation</button></div>}
    {state.pending && <div className="pending-message" role="status">
      <p>{state.busy ? 'Sending message…' : state.acknowledged ? 'Waiting for the message to appear in this conversation.' : 'Delivery is not confirmed. Retry will not create a second copy.'}</p>
      <p>{state.pending.text}</p>
      {!state.acknowledged && <button type="button" disabled={state.blocked || state.busy || !!running} onClick={retry}>Retry message</button>}
    </div>}
    <label htmlFor="prompt">Message</label><textarea ref={textarea} id="prompt" value={input} onChange={event => setInput(event.target.value)} rows={2}/>
    <div><button disabled={state.blocked || !enabled || !input.trim() || state.busy || !!running || !!state.pending}>Send</button>
      {running && <button type="button" onClick={() => api(`/api/conversations/${conversation}/cancel`, {turnId: running.id}).catch(exception => setError(exception.message))}>Stop</button>}
    </div>
  </form>;
}
