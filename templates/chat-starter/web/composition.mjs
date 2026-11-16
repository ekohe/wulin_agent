import {registry} from './result-registry.mjs';
import {inspectPresentation} from '@wulin/response-ui/openui-contract';
import {normalizeResultNumbers, sameFormValues} from '@wulin/response-ui/core';

// A layout can replace only exact source snapshots delivered in its own turn.
export function selectComposition(results, failed = new Set()) {
  const owned = new Map(results.filter(result => {
    if (result?.role !== 'answer') return false;
    try { registry.resolve({...result, payload: normalizeResultNumbers(result.payload)}); return true; } catch { return false; }
  }).map(result => [result.id, normalizeResultNumbers(result.payload)]));
  for (const envelope of results.toReversed()) {
    if (envelope?.kind !== 'openui' || envelope.version !== 1 || envelope.role !== 'context') continue;
    const payload = envelope.payload;
    if (!payload?.sources || Object.entries(payload.sources).some(([id, source]) => !owned.has(id) || !sameFormValues(owned.get(id), normalizeResultNumbers(source)))) continue;
    const result = normalizeResultNumbers(payload);
    const inspection = inspectPresentation(result);
    if (inspection.valid) return failed.has(payload) ? null : {id: envelope.id, result, inspection, snapshot: payload};
  }
  return null;
}
