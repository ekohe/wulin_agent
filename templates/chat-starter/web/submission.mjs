// A logical send retains its identity until server events acknowledge it.
export class Submission {
  constructor({conversation, storage, post, id = () => crypto.randomUUID()}) {
    this.conversation = conversation; this.storage = storage; this.post = post; this.id = id;
    this.key = `response-chat-pending:${conversation}`; this.listeners = new Set();
    this.state = {pending: null, busy: false, error: '', acknowledged: false, blocked: false};
    this.reloadStorage();
  }
  reloadStorage() {
    if (this.state.busy) return;
    try {
      const raw = this.storage.getItem(this.key);
      const pending = raw === null ? null : JSON.parse(raw);
      if (raw !== null && (!pending || pending.version !== 1 || pending.conversation !== this.conversation ||
          typeof pending.id !== 'string' || !pending.id || typeof pending.text !== 'string' || !pending.text.trim())) throw new Error('Invalid pending submission');
      this.update({pending, blocked: false, error: '', acknowledged: false});
    } catch {
      this.update({blocked: true, error: 'Pending message storage is unavailable or invalid. No message has been resent. Check storage access or review this conversation before starting a new one.'});
    }
  }
  clearPending() {
    try { this.storage.removeItem(this.key); }
    catch {
      this.update({blocked: true, error: 'Cannot clear pending message storage. Check storage access before sending again.'});
      return false;
    }
    this.update({pending: null, blocked: false}); return true;
  }
  subscribe = listener => { this.listeners.add(listener); return () => this.listeners.delete(listener); };
  snapshot = () => this.state;
  update(patch) { this.state = {...this.state, ...patch}; this.listeners.forEach(listener => listener()); }
  reconcile(turns) {
    const pending = this.state.pending;
    if (pending && turns.some(turn => turn.id === pending.id && turn.input === pending.text)) {
      if (this.clearPending()) this.update({error: '', acknowledged: true});
    }
  }
  submit(text) {
    let pending;
    try {
      if (this.state.blocked) throw new Error(this.state.error);
      if (this.state.pending && this.state.pending.text !== text) throw new Error('Resolve the pending message before sending a different one');
      if (this.inflight) return this.inflight;
      if (typeof text !== 'string' || !text.trim()) throw new Error('Enter a message');
      pending = this.state.pending;
      if (!pending) {
        pending = {version: 1, conversation: this.conversation, id: this.id(), text};
        // Persist before sending; a storage failure cannot produce an untracked send.
        this.storage.setItem(this.key, JSON.stringify(pending));
      }
    } catch (error) {
      this.update({error: error.message}); return Promise.reject(error);
    }
    this.update({pending, busy: true, error: '', acknowledged: false});
    this.inflight = Promise.resolve().then(() => this.post({id: pending.id, text: pending.text})).then(() => {
      this.update({acknowledged: true});
    }).catch(error => {
      if (!this.state.pending || this.state.pending.id !== pending.id) return;
      // An explicit request rejection did not accept the send. Transport/5xx
      // outcomes remain uncertain and retain the same identity for replay.
      if (error.status >= 400 && error.status < 500 && ![408, 429].includes(error.status)) {
        if (!this.clearPending()) throw error;
      }
      this.update({error: error.message}); throw error;
    }).finally(() => { this.inflight = null; this.update({busy: false}); });
    return this.inflight;
  }
  retry() {
    if (!this.state.pending) throw new Error('No pending message');
    return this.submit(this.state.pending.text);
  }
}
