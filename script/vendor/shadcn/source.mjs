import {transform} from "../../../spec/dummy/node_modules/esbuild/lib/main.js";

export const url = (name) => `https://ui.shadcn.com/r/styles/new-york/${name}.json`;
export const notice = "Adapted from shadcn/ui (MIT). See ../NOTICE.md.";
export const fileName = (name) => `${name}.jsx`;

// TSX to JSX, the wui: utility prefix, and the host's contrast-tested hover fills.
export async function convert(item, name) {
  if (item.files.length !== 1) throw new Error(`${name} has ${item.files.length} files; only single-file components are supported.`);
  let {code} = await transform(item.files[0].content, {loader: "tsx", jsx: "preserve", target: "esnext", format: "esm"});
  code = code.replaceAll("@/lib/utils", "../utils");
  code = code.replace(/bg-primary\/(80|90)/g, "bg-primary-hover").replace(/bg-destructive\/(80|90)/g, "bg-destructive-hover");
  code = code.replace(/\[--([^\]]+)\]/g, "[var(--$1)]");
  code = code.replace(/"([^"\\]*(?:\\.[^"\\]*)*)"/g, (literal) => {
    const value = JSON.parse(literal);
    if (value === "use client" || value.startsWith("@") || value.startsWith(".") || value === "class-variance-authority" || value === "lucide-react") return literal;
    if (!/\s/.test(value) && !/^(-?[a-z]+-|\[)/.test(value)) return literal;
    const classes = value.trim().split(/\s+/).filter((token) => !/(^|:)(animate-in|animate-out|fade-|zoom-|slide-)/.test(token));
    return JSON.stringify(classes.map((token) => `wui:${token}`).join(" "));
  });
  return {code};
}
