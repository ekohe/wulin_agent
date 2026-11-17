export function isFirstAssistantInTurn(messages, messageIndex) {
  if (messages[messageIndex]?.role !== "assistant") return false;

  for (let i = messageIndex - 1; i >= 0; i--) {
    if (messages[i].role === "user") return true;
    if (messages[i].role === "assistant") return false;
  }

  return true;
}

export function isLastAssistantInTurn(messages, messageIndex) {
  if (messages[messageIndex]?.role !== "assistant") return false;

  for (let i = messageIndex + 1; i < messages.length; i++) {
    if (messages[i].role === "user") return true;
    if (messages[i].role === "assistant") return false;
  }

  return true;
}

// The text of every assistant message in the turn that ends at messageIndex:
// a turn that paused for an approval continues in a later message.
export function turnText(messages, messageIndex) {
  const parts = [];
  for (let i = messageIndex; i >= 0 && messages[i].role === "assistant"; i--) {
    const text = messages[i].content
      .filter((part) => part.type === "text" && part.text.trim())
      .map((part) => part.text.trim())
      .join("\n\n");
    if (text) parts.unshift(text);
  }
  return parts.join("\n\n");
}

export function isInLatestTurn(messages, messageIndex) {
  const lastUserIndex = messages.findLastIndex((message) => message.role === "user");
  return messageIndex > lastUserIndex;
}

export function isTurnInProgress(messages, message, thread, hostBusy = false) {
  const active = (thread.isRunning && !thread.capabilities?.queue) || message.status?.type === "running";
  const paused = ["incomplete", "requires-action"].includes(message.status?.type);
  return isInLatestTurn(messages, messages.indexOf(message)) && (active || (hostBusy && !paused));
}

export function isLatestTurnComplete(messages, thread) {
  if (thread.isRunning && !thread.capabilities?.queue) return false;

  const last = messages.at(-1);
  return last?.status?.type !== "requires-action";
}

export function shouldShowTurnActions(messages, message, thread) {
  const messageIndex = messages.indexOf(message);
  if (messageIndex < 0 || message.role !== "assistant") return false;
  if (!isLastAssistantInTurn(messages, messageIndex)) return false;
  if (["running", "requires-action"].includes(message.status?.type)) return false;
  return !isInLatestTurn(messages, messageIndex) || isLatestTurnComplete(messages, thread);
}

export function shouldShowTurnFeedback(messages, message, thread) {
  return shouldShowTurnActions(messages, message, thread) && Boolean(message.metadata?.custom?.messageId);
}

// The tool the running turn reached last, so the working line can say what the
// assistant is on instead of only that it is busy.
export function currentStep(messages) {
  const last = messages.at(-1);
  if (last?.role !== "assistant") return null;
  return last.content.findLast((part) => part.type === "tool-call")?.toolName ?? null;
}
