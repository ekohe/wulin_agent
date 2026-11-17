// A live local continuation owns status until its stream finishes.
export function resolveStatus(serverStatus, {threadRunning, conversationId, selectedId}) {
  const status = serverStatus || "idle";
  if (
    threadRunning &&
    selectedId &&
    String(conversationId) === String(selectedId)
  ) {
    return "running";
  }
  return status;
}

export function withLocalRunning(items, {threadRunning, selectedId}) {
  if (!threadRunning || !selectedId) return items;

  return items.map((item) =>
    String(item.id) === String(selectedId) ? {...item, status: "running"} : item
  );
}
