import {useCallback, useLayoutEffect, useState} from "react";
import {measureOverflow} from "./overflow.js";

export function useOverflow(content, layoutKey) {
  const [element, setElement] = useState(null);
  const [overflow, setOverflow] = useState({vertical: false, horizontal: false});
  const ref = useCallback((node) => setElement(node), []);
  useLayoutEffect(() => {
    if (!element) return;
    const measure = () => {
      const next = measureOverflow(element);
      setOverflow((previous) => previous.vertical === next.vertical && previous.horizontal === next.horizontal ? previous : next);
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(element);
    if (element.firstElementChild) observer?.observe(element.firstElementChild);
    window.addEventListener("resize", measure);
    return () => { observer?.disconnect(); window.removeEventListener("resize", measure); };
  }, [element, content, layoutKey]);
  return {ref, ...overflow};
}
