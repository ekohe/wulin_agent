import {Component, memo, useCallback, useMemo} from "react";
import {Renderer} from "@openuidev/react-lang";
import {ResultSourcesContext, ResultLayoutContext} from "./context.js";
export {ResultSourcesContext, ResultLayoutContext, useResultSource} from "./context.js";

const fallback = <p role="status">Unable to display this layout. The original results remain available.</p>;

export class RenderBoundary extends Component {
  state = {failed: false, revision: this.props.revision};
  static getDerivedStateFromProps(props, state) {
    return props.revision === state.revision ? null : {failed: false, revision: props.revision};
  }
  static getDerivedStateFromError() { return {failed: true}; }
  componentDidCatch(error) {
    console.warn("OpenUI rendering failed", error.message);
    if (!this.props.streaming) this.props.onFailure?.();
  }
  render() { return this.state.failed ? fallback : this.props.children; }
}

// Hosts bind sources and actions. This surface accepts inspected layouts only;
// it does not execute tools or fetch records.
export const OpenUILayout = memo(function OpenUILayout({responseId, result, inspection, library, onFailure}) {
  const layout = useMemo(() => ({views: inspection.views || [], streaming: Boolean(result.streaming), revision: result.streaming ? result.ui : result, onFailure}), [inspection, result, onFailure]);
  const onError = useCallback((errors) => {
    if (!result.streaming && errors.some((e) => e.severity !== "warning")) onFailure?.();
  }, [result.streaming, onFailure]);
  if (result.streaming && !inspection.valid) return <p role="status">Composing response…</p>;
  if (!inspection.valid) return fallback;
  return <RenderBoundary key={responseId} revision={result.streaming ? result.ui : result} streaming={Boolean(result.streaming)} onFailure={onFailure}>
    <ResultSourcesContext.Provider value={result.sources}>
      <ResultLayoutContext.Provider value={layout}>
        <section className="wulin-agent-openui" aria-label="Generated response" aria-busy={Boolean(result.streaming)}>
          <fieldset disabled={Boolean(result.streaming)}>
            <Renderer response={result.ui} library={library} isStreaming={Boolean(result.streaming)} publishObservability={false} onError={onError} />
          </fieldset>
        </section>
      </ResultLayoutContext.Provider>
    </ResultSourcesContext.Provider>
  </RenderBoundary>;
});
