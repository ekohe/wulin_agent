// This profile's delivery adapter; canonical payload validation belongs to the
// trusted view registry, independently of transport and model prose.
const terminalStates = new Set(['completed', 'cancelled', 'failed', 'interrupted']);
export function applyEvents(state, incoming) {
  if (!Array.isArray(incoming)) throw new Error('Unsupported event batch');
  let next = state;
  for (const event of incoming) {
    if (!event || ![1, 2].includes(event.version) || event.conversationId !== state.id ||
        !Number.isSafeInteger(event.seq) || event.seq < 1 ||
        typeof event.partId !== 'string' || !event.partId) throw new Error('Unsupported conversation event');
    if (event.seq <= next.cursor) continue;
    if (event.seq !== next.cursor + 1) throw new Error('Delivery gap; reload this conversation');
    if (event.type === 'operation') {
      const receipt = event.payload;
      if (event.version !== 2 || event.turnId !== null || !receipt || receipt.version !== 1 ||
          event.partId !== receipt.id || typeof receipt.sourceId !== 'string' ||
          !['save', 'validate', 'commit', 'cancel'].includes(receipt.action) ||
          receipt.result?.kind !== 'draft' || receipt.result.role !== 'answer' ||
          receipt.result.payload?.id !== receipt.sourceId) throw new Error('Invalid host operation');
      const operations = next.operations || [];
      if (operations.some(item => item.id === receipt.id)) throw new Error('Duplicate operation identity');
      next = {...next, cursor: event.seq, operations: [...operations, receipt]};
      continue;
    }
    if (typeof event.turnId !== 'string' || !event.turnId) throw new Error('Invalid model turn');
    const old = next.turns.find(turn => turn.id === event.turnId);
    if (!old && event.type !== 'user') throw new Error('Missing turn');
    if (old?.status) throw new Error('Event after terminal turn');
    let turn = old || {id: event.turnId, input: '', text: '', results: [], status: null};
    if (event.type === 'user') {
      if (old || typeof event.payload !== 'string' || !event.payload.trim()) throw new Error('Invalid user event');
      turn = {...turn, input: event.payload};
    } else if (event.type === 'text') {
      if (typeof event.payload !== 'string') throw new Error('Invalid text event');
      turn = {...turn, text: turn.text + event.payload};
    } else if (event.type === 'result') {
      if (!event.payload || event.partId !== event.payload.id) throw new Error('Invalid result identity');
      if (turn.results.some(result => result.id === event.payload.id)) throw new Error('Duplicate canonical result identity');
      turn = {...turn, results: [...turn.results, event.payload]};
    } else if (event.type === 'terminal') {
      if (!event.payload || !terminalStates.has(event.payload.status) ||
          (event.payload.message != null && typeof event.payload.message !== 'string')) throw new Error('Invalid terminal event');
      turn = {...turn, status: event.payload.status, error: event.payload.message};
    } else throw new Error('Unsupported event type');
    next = {...next, cursor: event.seq, turns: old ? next.turns.map(item => item.id === turn.id ? turn : item) : [...next.turns, turn]};
  }
  return next;
}
