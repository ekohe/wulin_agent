import {createContext, useContext, useMemo, useState, useCallback} from "react";
import {useAui, useAuiState} from "@assistant-ui/react";
import {presentationState} from "../../../../packages/response-ui/src/presentationState.js";
import {isTurnInProgress} from "../turnFeedback";
import {turnParts, planTurn} from "../turnPresentation";

const PresentationContext = createContext({owner: null, followUp: () => {}});
const FailureContext = createContext({enabled: false, busy: false, failed: new Set(), fail: () => {}});
export {ResultSourcesContext, ResultLayoutContext, useResultSource} from "../../../../packages/response-ui/src/openui/index.js";

export function PresentationFailureProvider({children, enabled = false, busy = false}) {
  const [failed, setFailed] = useState(() => new Set());
  const fail = useCallback((snapshot) => setFailed((previous) =>
    !snapshot || previous.has(snapshot) ? previous : new Set([...previous, snapshot])), []);
  const context = useMemo(() => ({enabled, busy, failed, fail}), [enabled, busy, failed, fail]);
  return (
    <FailureContext.Provider value={context}>
      {children}
    </FailureContext.Provider>
  );
}

export function OpenUIMessageProvider({children}) {
  const aui = useAui();
  const thread = useAuiState((s) => s.thread);
  const messages = thread.messages;
  const message = useAuiState((s) => s.message);
  const parts = useMemo(
    () => turnParts(messages, messages.indexOf(message)),
    [messages, message],
  );
  const plan = useMemo(() => planTurn(parts), [parts]);
  const owner = plan.owner;
  const {enabled, busy, failed, fail} = useContext(FailureContext);
  const pending = isTurnInProgress(messages, message, thread, busy);
  const presentation = presentationState({enabled, pending, composition: owner, failed: failed.has(owner?.result)});
  const failOwner = useCallback(() => fail(owner?.result), [fail, owner?.result]);
  const context = useMemo(
    () => ({
      selected: owner,
      owner: presentation.composition,
      presentation,
      parts,
      plan,
      tools: plan.tools,
      sources: plan.sources,
      fail: failOwner,
      followUp: (prompt) =>
        aui.thread().append({
          role: "user",
          content: [{type: "text", text: prompt}],
        }),
    }),
    [owner, presentation.phase, presentation.composition, failOwner, aui, parts, plan],
  );
  return (
    <PresentationContext.Provider value={context}>
      {children}
    </PresentationContext.Provider>
  );
}

export function usePresentation() {
  return useContext(PresentationContext);
}
