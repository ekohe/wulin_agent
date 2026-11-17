import {useAuiState} from "@assistant-ui/react";
import {
  isFirstAssistantInTurn,
  shouldShowTurnActions,
  shouldShowTurnFeedback,
} from "./turnFeedback";
import {exportTurn, turnParts, turnSources} from "./turnPresentation";
import {isEditDraft} from "./editDraft";
import {strings} from "./strings";

export function useShowTurnFeedback() {
  return useAuiState((state) =>
    shouldShowTurnFeedback(state.thread.messages, state.message, state.thread),
  );
}

export function useTurnExport() {
  const messages = useAuiState((s) => s.thread.messages);
  const message = useAuiState((s) => s.message);
  const show = useAuiState((s) => shouldShowTurnActions(s.thread.messages, s.message, s.thread));
  const index = messages.indexOf(message);
  if (!show) return null;
  return {
    copy: () => exportTurn(messages, index),
    label: turnSources(turnParts(messages, index)).some(isEditDraft)
      ? strings.copySavedDraft
      : strings.copyResult,
  };
}

export function useShowTurnRole() {
  return useAuiState((state) =>
    isFirstAssistantInTurn(
      state.thread.messages,
      state.thread.messages.indexOf(state.message),
    ),
  );
}
