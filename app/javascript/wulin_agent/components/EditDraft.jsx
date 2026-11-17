import {useEffect, useMemo, useSyncExternalStore} from "react";
import {isEditDraft, requestEditDraft} from "../editDraft";
import {DraftPanel} from "./DraftPanel";
import {DraftRecovery, useDraftControllers} from "../../../../packages/response-ui/src/index.js";
import {formControls} from "../ui/formControls";
import {strings} from "../strings";

export function EditDraft({result}) {
  const controllers = useDraftControllers();
  const controller = useMemo(() => controllers.get(result.id, {
    captured: {payload: result},
    request: async body => ({payload: await requestEditDraft(result.id, body?.action, body?.revision, body?.values)}),
    validate: next => {
      if (!isEditDraft(next.payload) || next.payload.id !== result.id) throw new Error(strings.draftUnsupported);
    },
  }), [controllers, result.id]);
  const state = useSyncExternalStore(controller.subscribe, controller.snapshot, controller.snapshot);
  useEffect(() => { controller.activate(); controller.action(null); }, [controller]);
  if (!isEditDraft(state.current.payload)) return <p role="status">{strings.draftUnsupported}</p>;
  return <>
    <DraftRecovery state={state} components={formControls} onReload={() => controller.action(null)} onRestore={() => controller.restore()} onDiscard={() => controller.discard()} />
    <DraftPanel draft={state.current.payload} values={state.values} busy={state.busy} loaded={state.loaded && !state.recovery} error={state.error}
      editing={state.editing} onEdit={() => controller.edit()} onChange={values => controller.change(values)} onAction={intent => controller.action(intent)} />
  </>;
}
