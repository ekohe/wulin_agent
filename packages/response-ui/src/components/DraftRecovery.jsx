import {ChangePreview} from "./ChangePreview.jsx";
import {formFields} from "../structuredForm.js";
import {formComponents} from "../formComponents.jsx";
import {isTerminalDraft} from "../draft.js";
import {strings} from "../strings.js";

const read = (values, path) => path.reduce((value, key) => value?.[key], values);

export function DraftRecovery({state, onReload, onRestore, onDiscard, components}) {
  const draft = state.current.payload;
  const {Button} = formComponents(components);
  if (!state.seen) return null;
  const fields = state.recovery ? formFields(draft.form, state.recovery) : [];
  const changes = fields?.filter(field => !Object.is(read(draft.values, field.path), field.value)).map(field => ({
    field: field.path.join("."), label: field.title || field.path.join("."), before: read(draft.values, field.path), after: field.value,
  })) || [];
  const closed = isTerminalDraft(draft);
  return <div className="wulin-agent-draft-recovery">
    {!state.loaded && <div className="wulin-agent-draft-recovery__notice">
      <p role="status">{strings.draftRecoveryRetained}</p>
      <Button disabled={state.busy} onClick={onReload}>{strings.draftRecoveryReload}</Button>
    </div>}
    {state.recovery && <section className="wulin-agent-draft-recovery__notice" aria-label={strings.draftRecoveryLabel}>
      <p role="status">{strings.draftRecoveryPreserved}</p>
      {fields && <ChangePreview changes={changes} fields={fields}/>}
      {!state.recoveryCompatible && <>
        <p role="status">{strings.draftRecoveryIncompatible}</p>
        <pre className="wulin-agent-draft-recovery__values">{JSON.stringify(state.recovery, null, 2)}</pre>
      </>}
      {closed && <p>{strings.draftRecoveryClosed}</p>}
      {!closed && state.recoveryCompatible && <Button disabled={state.busy || !state.loaded} onClick={onRestore}>{strings.draftRecoveryRestore}</Button>}
      <Button onClick={onDiscard}>{strings.draftRecoveryDiscard}</Button>
    </section>}
  </div>;
}
