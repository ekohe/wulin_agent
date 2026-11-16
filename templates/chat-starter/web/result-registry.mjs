import {createResultRegistry, isValueReferenceSet, isAnalysisResult, isEditDraft, resultText} from '@wulin/response-ui/core';

export const registry = createResultRegistry({
  analysis: {validate: isAnalysisResult, toText: resultText},
  draft: {validate: isEditDraft, toText: resultText},
  value_references: {validate: isValueReferenceSet, toText: () => { throw new Error('References are not a standalone answer'); }},
});
