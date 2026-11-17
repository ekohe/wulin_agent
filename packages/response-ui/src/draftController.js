import {isTerminalDraft, sameFormValues} from "./draft.js";
import {formFields} from "./structuredForm.js";
function mergeLocalEdits(base, local, latest) {
  if (sameFormValues(base, local)) return structuredClone(latest);
  const record = value => value && typeof value === 'object' && !Array.isArray(value);
  if (![base, local, latest].every(record)) return structuredClone(local);
  const next = structuredClone(latest);
  for (const key of new Set([...Object.keys(base), ...Object.keys(local)])) {
    if (Object.hasOwn(base, key) === Object.hasOwn(local, key) && sameFormValues(base[key], local[key])) continue;
    if (!Object.hasOwn(local, key)) delete next[key];
    else Object.defineProperty(next, key, {value: mergeLocalEdits(base[key], local[key], latest[key]), enumerable: true, writable: true, configurable: true});
  }
  return next;
}

// Current owned state and the user's working copy have independent lifecycles.
export class DraftController {
  constructor({captured, request, validate}) {
    this.epoch = 0; this.choice = 0; this.request = request; this.validate = validate; this.listeners = new Set();
    this.state = {current: captured, values: structuredClone(captured.payload.values),
      loaded: false, seen: false, busy: false, editing: false, error: '', recovery: null, recoveryCompatible: true};
  }
  subscribe = listener => { this.listeners.add(listener); return () => this.listeners.delete(listener); };
  snapshot = () => this.state;
  update(patch) { if (!this.disposed) { this.state = {...this.state, ...patch}; this.listeners.forEach(fn => fn()); } }
  activate() { this.disposed = false; }
  dispose() { this.disposed = true; this.epoch++; this.refreshQueued = false; this.state = {...this.state, busy: false}; this.listeners.clear(); }
  change(values) {
    if (this.state.loaded && !this.state.busy && !this.state.recovery && !isTerminalDraft(this.state.current.payload)) this.update({values: structuredClone(values)});
  }
  edit() { this.update({editing: true}); }
  restore() {
    if (this.state.busy || !this.state.loaded || !this.state.recovery || !this.state.recoveryCompatible || isTerminalDraft(this.state.current.payload)) return;
    this.choice++;
    this.update({values: this.state.recovery, recovery: null, editing: true});
  }
  discard() { this.choice++; this.update({values: structuredClone(this.state.current.payload.values), recovery: null, editing: false}); }
  async action(intent = null) {
    if (this.state.busy) { if (intent === null) this.refreshQueued = true; return; }
    if (intent !== null && (!this.state.loaded || this.state.recovery)) throw new Error('Reload and resolve local edits first');
    const epoch = this.epoch, choice = this.choice;
    const previous = this.state;
    const proposed = previous.recovery || previous.values;
    const keep = previous.recovery || (previous.seen && !sameFormValues(proposed, previous.current.payload.values));
    this.update({busy: true, error: ''});
    try {
      const value = await this.request(intent ? {action: intent, revision: previous.current.payload.revision,
        ...(['save', 'validate'].includes(intent) ? {values: previous.values} : {})} : undefined);
      if (this.disposed || epoch !== this.epoch) return;
      this.validate(value);
      if (value.payload.revision < previous.current.payload.revision) throw new Error('Received an older draft revision; reload current state');
      const merged = intent === null && keep && choice === this.choice ? mergeLocalEdits(previous.current.payload.values, proposed, value.payload.values) : null;
      const recovery = merged && !sameFormValues(merged, value.payload.values) ? merged : null;
      this.update({current: value, values: structuredClone(value.payload.values), recovery,
        loaded: true, seen: true, editing: false,
        recoveryCompatible: !recovery || formFields(value.payload.form, recovery) !== null});
    } catch (error) { if (!this.disposed && epoch === this.epoch) this.update({loaded: false, error: error.message}); }
    finally {
      if (this.disposed || epoch !== this.epoch) return;
      this.update({busy: false});
      if (this.refreshQueued && !this.disposed) { this.refreshQueued = false; await this.action(null); }
    }
  }
}

export function validateOwnedDraft(value, captured, registry) {
  registry.resolve(value);
  if (value.kind !== 'draft' || value.role !== 'answer' || value.payload.id !== captured.payload.id) throw new Error('Unexpected owned draft response');
}

// Layouts borrow controllers; the owning conversation ends their lifecycle.
export class DraftControllers {
  controllers = new Map();
  get(id, options) {
    if (!this.controllers.has(id)) this.controllers.set(id, new DraftController(options));
    return this.controllers.get(id);
  }
  activate() { for (const controller of this.controllers.values()) controller.activate(); }
  dispose() { for (const controller of this.controllers.values()) controller.dispose(); }
}
