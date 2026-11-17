// Measure the rendered viewport, not guessed line counts or serialized length.
export function measureOverflow({scrollHeight, clientHeight, scrollWidth, clientWidth}) {
  return {vertical: clientHeight > 0 && scrollHeight - clientHeight > 1,
    horizontal: clientWidth > 0 && scrollWidth - clientWidth > 1};
}
