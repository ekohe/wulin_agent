import {replace} from "../replace.mjs";

export const url = (name) => `https://reactbits.dev/r/${name}-JS-CSS.json`;
export const notice = "Adapted from React Bits (MIT + Commons Clause). See ../NOTICE.md.";
export const fileName = (name) => `${name}.jsx`;
export const stylesheet = "app/assets/stylesheets/wulin_agent/_reactbits.generated.scss";

// The component's stylesheet moves into the scoped Sass; its import goes.
export async function convert(item, name) {
  const files = Object.fromEntries(item.files.map((file) => [file.path, file.content]));
  let code = replace(files[`${name}.jsx`], "'use client';\n\n", "");
  code = replace(code, `import './${name}.css';\n`, "");
  return {code, css: files[`${name}.css`].trim()};
}
