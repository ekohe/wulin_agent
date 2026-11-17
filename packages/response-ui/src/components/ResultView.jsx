export function ResultView({envelope, registry, viewProps = {}}) {
  const {View} = registry.resolve(envelope);
  if (envelope.role === "context") return null;
  if (!View) throw new TypeError("The host did not register a result view");
  return <View {...viewProps} result={envelope.payload} />;
}
