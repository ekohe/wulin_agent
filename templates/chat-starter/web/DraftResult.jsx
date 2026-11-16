import React, {useEffect, useMemo, useRef, useSyncExternalStore} from 'react';
import {ChangePreview, DraftPanel} from '@wulin/response-ui';
import {formFields} from '@wulin/response-ui/core';
import {DraftController, validateOwnedDraft} from './draft-controller.mjs';
import {api} from './api.mjs';

export function DraftResult({captured, conversation, registry, operation}) {
  const path = `/api/conversations/${conversation}/drafts/${encodeURIComponent(captured.payload.id)}`;
  const controller = useMemo(() => new DraftController({captured, request: body => api(path, body), validate: value => validateOwnedDraft(value, captured, registry)
  }), [path, registry]);
  const state = useSyncExternalStore(controller.subscribe, controller.snapshot);
  useEffect(() => { controller.activate(); controller.action(null); return () => controller.dispose(); }, [controller]);
  const previousOperation = useRef(operation);
  useEffect(() => { if (operation && previousOperation.current !== operation) controller.action(null); previousOperation.current = operation; }, [controller, operation]);
  if (!state.seen) return <section aria-label={captured.payload.title}>
    <h3>{captured.payload.title}</h3><p role={state.error ? 'alert' : 'status'}>{state.error || 'Loading current draft…'}</p>
    {state.error && <button disabled={state.busy} onClick={() => controller.action(null)}>Reload current draft</button>}
  </section>;
  const draft = state.current.payload;
  const fields = state.recovery ? formFields(draft.form, state.recovery) : [];
  const read = (values, path) => path.reduce((value, key) => value?.[key], values);
  const changes = fields?.filter(field => !Object.is(read(draft.values, field.path), field.value)).map(field => ({
    field: field.path.join('.'), label: field.title || field.path.join('.'), before: read(draft.values, field.path), after: field.value,
  })) || [];
  return <div className="draft-host">
    {!state.loaded && <div className="draft-recovery"><p role="status">Your local edits are retained. Reload the current draft before continuing.</p><button disabled={state.busy} onClick={() => controller.action(null)}>Reload current draft</button></div>}
    {state.recovery && <section className="draft-recovery" aria-label="Preserved local edits">
      <p role="status">Your local edits were preserved. Compare them with the current saved draft before continuing.</p>
      {fields && <ChangePreview changes={changes} fields={fields}/>}
      {!state.recoveryCompatible && <><p role="status">The form structure changed. These edits cannot be restored to the current form. Keep them for a new draft or use the saved values.</p><pre className="recovery-values">{JSON.stringify(state.recovery, null, 2)}</pre></>}
      {['committed', 'cancelled', 'expired'].includes(draft.status) && <p>This draft is closed. Prepare a new draft to apply the retained edits.</p>}
      {!['committed', 'cancelled', 'expired'].includes(draft.status) && state.recoveryCompatible && <button disabled={state.busy || !state.loaded} onClick={() => controller.restore()}>Restore local edits</button>}
      <button onClick={() => controller.discard()}>Use saved values</button>
    </section>}
    <DraftPanel draft={draft} values={state.values} loaded={state.loaded && !state.recovery} busy={state.busy}
      editing={state.editing} error={state.error} onChange={values => controller.change(values)}
      onEdit={() => controller.edit()} onAction={intent => controller.action(intent)}/>
  </div>;
}
