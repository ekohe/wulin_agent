import {useContext} from "react";
import {components, createUILibrary} from "./contract.js";
import {ResultLayoutContext} from "./context.js";
import {RenderBoundary} from "./OpenUILayout.jsx";
import renderers from "../generated/renderers.js";

export {ResponseTabs} from "./ResponseTabs.jsx";
export {tabItems} from "./panel.jsx";

function MissingBinding() {
  throw new Error("This host has not connected this component.");
}

// A host overrides any component by name; the override receives the same
// {props, renderNode} as its render.jsx. Model properties never supply
// callbacks. A `host` component with a render.jsx keeps it and receives the
// override as `Host`.
export function createResponseLibrary(overrides = {}) {
  function rendererFor({name, host}) {
    const View = renderers[name], Binding = overrides[name];
    if (host && View) return args => <View {...args} Host={Binding || MissingBinding} />;
    if (host) return Binding || MissingBinding;
    return Binding || View;
  }
  const guarded = Object.fromEntries(components.map((component) => {
    const View = rendererFor(component);
    if (!View) throw new TypeError(`No renderer is registered for ${component.name}`);
    return [component.name, function GuardedComponent(args) {
      const {streaming, revision, onFailure} = useContext(ResultLayoutContext);
      return <RenderBoundary streaming={streaming} revision={revision} onFailure={onFailure}><View {...args} /></RenderBoundary>;
    }];
  }));
  return createUILibrary(guarded);
}
