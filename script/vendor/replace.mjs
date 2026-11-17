// Adaptations fail loudly when upstream changes instead of silently not applying.

// Replace every occurrence; there must be exactly `count`.
export function replace(code, from, to, count = 1) {
  const found = typeof from === "string" ? code.split(from).length - 1 : (code.match(from) || []).length;
  if (found !== count) throw new Error(`expected ${count} of ${from}, found ${found}; upstream changed`);
  return typeof from === "string" ? code.replaceAll(from, to) : code.replace(from, to);
}

// Replace the first occurrence, which must exist.
export function replaceFirst(code, from, to) {
  if (!code.includes(from)) throw new Error(`expected ${from}; upstream changed`);
  return code.replace(from, to);
}
