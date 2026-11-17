import {createContext, useContext, useId, useRef, useState} from "react";
import {useIsStreaming} from "@openuidev/react-lang";
import {components, createUILibrary} from "./contract.js";
import {useResultSource, ResultLayoutContext} from "./context.js";
import {RenderBoundary} from "./OpenUILayout.jsx";
import {ownedSources, panelOrder} from "./layout.js";
import {AnalysisResult} from "../components/AnalysisResult.jsx";
import {AnalysisSummary} from "../components/AnalysisSummary.jsx";
import {AnalysisDataTable} from "../components/AnalysisDetails.jsx";
import {RichText} from "../components/RichText.jsx";
import {ResultNotes} from "../components/ResultNotes.jsx";
import {formatNumber} from "../presentationFormat.js";
import {strings} from "../strings.js";

const PanelSources = createContext(new Set());
function Panel({children, renderNode}) {
  return <PanelSources.Provider value={ownedSources(children)}>
    <div className="wulin-agent-openui__stack">{renderNode(panelOrder(children))}</div>
  </PanelSources.Provider>;
}
export function ResponseTabs({items, label = "Response views"}) {
  const [selected, setSelected] = useState(0);
  const buttons = useRef([]);
  const id = useId();
  const active = Math.min(selected, Math.max(0, items.length - 1));
  function navigate(event, index) {
    const keys = {ArrowRight: (index + 1) % items.length, ArrowLeft: (index + items.length - 1) % items.length, Home: 0, End: items.length - 1};
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    setSelected(keys[event.key]);
    buttons.current[keys[event.key]]?.focus();
  }
  return <div className="wulin-agent-response-tabs">
    <div role="tablist" aria-label={label}>{items.map((item, index) => <button type="button" key={index}
      ref={element => { buttons.current[index] = element; }} role="tab" id={`${id}-tab-${index}`}
      aria-controls={`${id}-panel-${index}`} aria-selected={index === active} tabIndex={index === active ? 0 : -1}
      onKeyDown={event => navigate(event, index)} onClick={() => setSelected(index)}>{item.label}</button>)}</div>
    {items.map((item, index) => <div key={index} role="tabpanel" id={`${id}-panel-${index}`}
      aria-labelledby={`${id}-tab-${index}`} tabIndex={0} hidden={index !== active}>{item.content}</div>)}
  </div>;
}
function Analysis({props}) {
  return <AnalysisResult result={useResultSource(props.source)} showSummary />;
}
function Uncovered({source, children}) {
  return useContext(PanelSources).has(source) ? null : children;
}
function DataTable({props}) {
  const source = useResultSource(props.source);
  const streaming = useIsStreaming();
  return <Uncovered source={props.source}>{streaming ? <p role="status">{strings.loadingDetails}</p> : <AnalysisDataTable result={source} showScope />}</Uncovered>;
}
function Summary({props}) {
  const source = useResultSource(props.source);
  const streaming = useIsStreaming();
  return <Uncovered source={props.source}>{streaming ? <p role="status">{strings.loadingAnalysis}</p> : <AnalysisSummary result={source} />}</Uncovered>;
}
function Scope({props}) {
  const source = useResultSource(props.source);
  const streaming = useIsStreaming();
  return <Uncovered source={props.source}><details className="wulin-agent-result-details">
    <summary>{strings.dataDetails}</summary><p>{streaming ? strings.loadingScope : source.dataset.scope.description}</p>
  </details></Uncovered>;
}
function Metric({props}) {
  const source = useResultSource(props.source);
  const streaming = useIsStreaming();
  if (streaming) return <p role="status">{strings.loadingMetric}</p>;
  const {dataset} = source;
  return <dl className="wulin-agent-openui__metric"><dt>{strings.metricLabels[props.metric]}
    {props.metric === "group_count" ? "" : ` · ${dataset.measure.label}`}</dt>
    <dd>{formatNumber(dataset[props.metric], props.metric === "group_count" ? {precision: 0} : dataset.measure)}</dd></dl>;
}
function MissingBinding() {
  throw new Error("This host has not connected this component.");
}

// Hosts supply interaction bindings; model properties never supply callbacks.
export function createResponseLibrary(overrides = {}) {
  const TabsView = overrides.ResponseTabs || ResponseTabs;
  const DraftView = overrides.DraftEditor || MissingBinding;
  const renderers = {
    Stack: ({props, renderNode}) => <Panel renderNode={renderNode}>{props.children}</Panel>,
    Card: ({props, renderNode}) => <section className="wulin-agent-openui__card">
      {props.title && <h3 className="wulin-agent-card-heading">{props.title}</h3>}{renderNode(props.children)}</section>,
    Tabs: ({props, renderNode}) => <TabsView items={(props.items || []).filter(item => item?.props).map(item => ({label: item.props.label, content: renderNode(item)}))} />,
    Tab: ({props, renderNode}) => <Panel renderNode={renderNode}>{props.children}</Panel>,
    Text: ({props}) => <RichText text={props.text} />,
    Notice: ({props}) => <ResultNotes messages={[props.text]} role={props.level === "warning" ? "alert" : undefined} renderMessage={text => <RichText text={text} />} />,
    Analysis, DataTable, Summary, Metric, Scope,
    DraftHelp: () => <details className="wulin-agent-result-details"><summary>{strings.draftHelpLabel}</summary><p>{strings.draftHelp}</p></details>,
    FollowUp: MissingBinding,
    ...overrides,
    DraftEditor: args => useIsStreaming() ? <p role="status">{strings.preparingEditor}</p> : <DraftView {...args} />,
  };
  const guarded = Object.fromEntries(components.map(({name}) => {
    const View = renderers[name];
    if (!View) throw new TypeError(`No renderer is registered for ${name}`);
    return [name, function GuardedComponent(args) {
    const {streaming, revision, onFailure} = useContext(ResultLayoutContext);
      return <RenderBoundary streaming={streaming} revision={revision} onFailure={onFailure}><View {...args} /></RenderBoundary>;
    }];
  }));
  return createUILibrary(guarded);
}
