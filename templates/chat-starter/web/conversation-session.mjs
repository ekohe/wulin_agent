// A transient history failure cannot invalidate a persisted request identity.
export async function restoreConversation({storage, read, create, key = 'response-chat-conversation'}) {
  let id = storage.getItem(key), result, warning = '';
  if (id) {
    try { result = await read(id); }
    catch (error) {
      if (error.status === 404) id = null;
      else if ([401, 403].includes(error.status)) throw error;
      else warning = 'History is temporarily unavailable. Pending messages are retained.';
    }
  }
  if (!id) ({id} = await create());
  if (typeof id !== 'string' || !id) throw new Error('Invalid conversation identity');
  if (result && !Array.isArray(result.events)) throw new Error('Unsupported conversation history');
  storage.setItem(key, id);
  return {id, events: result?.events || [], warning};
}
