import React, {createContext, useContext, useMemo, useState} from 'react';
import {ResultNotes, RichText} from '@wulin/response-ui';
import {presentationState, referenceBindings} from '@wulin/response-ui/core';
import {OpenUILayout, createResponseLibrary, useResultSource} from '@wulin/response-ui/openui';
import {selectComposition} from './composition.mjs';

const Bindings = createContext(null);
const library = createResponseLibrary({
  DraftEditor: ({props}) => {
    const source = useResultSource(props.source);
    const {results, renderResult} = useContext(Bindings);
    const captured = results.find(result => result.id === props.source && result.payload.id === source.id);
    return captured ? renderResult(captured) : <p role="alert">Draft source is unavailable.</p>;
  },
  Text: ({props}) => <RichText text={props.text} valueReferences={useContext(Bindings).references} />,
  Notice: ({props}) => {
    const {references} = useContext(Bindings);
    return <ResultNotes messages={[props.text]} role={props.level === 'warning' ? 'alert' : 'status'} renderMessage={text => <RichText text={text} valueReferences={references} />} />;
  },
  FollowUp: ({props}) => {
    const {followUp} = useContext(Bindings);
    return <button type="button" className="wulin-agent-openui__follow-up" onClick={() => followUp(props.prompt)}>{props.label}</button>;
  },
});

export function TurnResults({turn, renderResult, followUp, openuiEnabled = true, deliveryFailed = false}) {
  const [failed, setFailed] = useState(() => new Set());
  const composition = useMemo(() => selectComposition(turn.results, failed), [turn.results, failed]);
  const bindings = {results: turn.results, renderResult, followUp, references: referenceBindings(turn.results)};
  const interrupted = deliveryFailed && !turn.status;
  const presentation = presentationState({enabled: openuiEnabled, pending: !turn.status && !interrupted, composition: interrupted ? null : composition});
  const visible = presentation.composition;
  const covered = new Set(visible ? composition.inspection.refs : []);
  return <Bindings.Provider value={bindings}>
    <fieldset disabled={!turn.status} className="turn-results">
      {presentation.showUncomposed && turn.results.filter(result => result.role === 'answer' && !covered.has(result.id)).map(result => <React.Fragment key={result.id}>{renderResult(result)}</React.Fragment>)}
      {visible && <OpenUILayout responseId={composition.id} result={composition.result} inspection={composition.inspection} library={library}
        onFailure={() => setFailed(previous => previous.has(composition.snapshot) ? previous : new Set([...previous, composition.snapshot]))} />}
    </fieldset>
  </Bindings.Provider>;
}
