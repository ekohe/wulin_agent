import {useContext} from "react";
import {defaultVocabulary} from "./vocabulary.js";
import {ResultLayoutContext, VocabularyContext} from "./context.js";
import {RenderBoundary} from "./OpenUILayout.jsx";
import builtinRenderers from "../generated/renderers.js";

export {ResponseTabs} from "./ResponseTabs.jsx";
export {tabItems} from "./panel.jsx";

function MissingBinding() {
  throw new Error("This host has not connected this component.");
}

// `renderers` are the render.jsx files of a host's own component folders, by
// name. A host overrides any component by name; the override receives the same
// {props, renderNode} as its render.jsx. Model properties never supply
// callbacks. A `host` component with a render.jsx keeps it and receives the
// override as `Host`.
export function createResponseLibrary(overrides = {}, {vocabulary = defaultVocabulary, renderers = {}} = {}) {
  const views = {...builtinRenderers, ...renderers};
  function rendererFor({name, host}) {
    const View = views[name], Binding = overrides[name];
    if (host && View) return args => <View {...args} Host={Binding || MissingBinding} />;
    if (host) return Binding || MissingBinding;
    return Binding || View;
  }
  const guarded = Object.fromEntries(vocabulary.components.map((component) => {
    const View = rendererFor(component);
    if (!View) throw new TypeError(`No renderer is registered for ${component.name}`);
    return [component.name, function GuardedComponent(args) {
      const {streaming, revision, onFailure} = useContext(ResultLayoutContext);
      return <VocabularyContext.Provider value={vocabulary}>
        <RenderBoundary streaming={streaming} revision={revision} onFailure={onFailure}><View {...args} /></RenderBoundary>
      </VocabularyContext.Provider>;
    }];
  }));
  return vocabulary.library(guarded);
}
