import React, {useEffect, useMemo, useRef, useSyncExternalStore} from 'react';
import {DraftRecovery, DraftPanel, DraftStateScope, useDraftControllers} from '@wulin/response-ui';
import {validateOwnedDraft} from './draft-controller.mjs';
import {api} from './api.mjs';

export function DraftStateProvider({conversation, children}) {
  return <DraftStateScope scope={conversation}>{children}</DraftStateScope>;
}

export function DraftResult({captured, conversation, registry, operation}) {
  const path = `/api/conversations/${conversation}/drafts/${encodeURIComponent(captured.payload.id)}`;
  const controllers = useDraftControllers();
  const controller = useMemo(() => controllers.get(captured.payload.id, {captured, request: body => api(path, body), validate: value => validateOwnedDraft(value, captured, registry)
  }), [controllers, path, registry]);
  const state = useSyncExternalStore(controller.subscribe, controller.snapshot, controller.snapshot);
  useEffect(() => { controller.activate(); controller.action(null); }, [controller]);
  const previousOperation = useRef(operation);
  useEffect(() => { if (operation && previousOperation.current !== operation) controller.action(null); previousOperation.current = operation; }, [controller, operation]);
  if (!state.seen) return <section aria-label={captured.payload.title}>
    <h3>{captured.payload.title}</h3><p role={state.error ? 'alert' : 'status'}>{state.error || 'Loading current draft…'}</p>
    {state.error && <button disabled={state.busy} onClick={() => controller.action(null)}>Reload current draft</button>}
  </section>;
  const draft = state.current.payload;
  return <div className="draft-host">
    <DraftRecovery state={state} onReload={() => controller.action(null)} onRestore={() => controller.restore()} onDiscard={() => controller.discard()} />
    <DraftPanel draft={draft} values={state.values} loaded={state.loaded && !state.recovery} busy={state.busy}
      editing={state.editing} error={state.error} onChange={values => controller.change(values)}
      onEdit={() => controller.edit()} onAction={intent => controller.action(intent)}/>
  </div>;
}
