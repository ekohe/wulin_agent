// Metadata belongs to the host; formatting never infers a unit from a label.
export function formatNumber(value, {precision, currency, locale} = {}) {
  if (!Number.isFinite(value)) return "—";
  const digits =
    Number.isInteger(precision) && precision >= 0 && precision <= 20
      ? precision
      : undefined;
  const options = {
    maximumFractionDigits: digits ?? 6,
    ...(digits == null ? {} : {minimumFractionDigits: digits}),
  };
  if (typeof currency === "string" && /^[A-Z]{3}$/.test(currency))
    Object.assign(options, {style: "currency", currency});
  return new Intl.NumberFormat(locale, options).format(value);
}
export function formatShare(value, locale) {
  return Number.isFinite(value)
    ? new Intl.NumberFormat(locale, {
        style: "percent",
        maximumFractionDigits: 1,
      }).format(value)
    : "—";
}
export function formatScalar(value, field = {}) {
  if (value == null || value === "") return "—";
  // Preserve decimal strings exactly: no float conversion or rounding of money.
  if (
    field.format === "decimal" &&
    typeof value === "string" &&
    /^-?\d+(\.\d+)?$/.test(value)
  ) {
    const [whole, fraction] = value.split(".");
    return (
      whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") +
      (fraction == null ? "" : `.${fraction}`)
    );
  }
  if (typeof value === "number") return formatNumber(value, field);
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

export function formatFilter(filter) {
  const operators = {equals: "=", eq: "=", not_equals: "≠", gt: ">", gte: "≥", lt: "<", lte: "≤", include: "contains", contains: "contains"};
  const operand = filter.value_from != null
    ? `${formatScalar(filter.value_from)}–${formatScalar(filter.value_to)}`
    : Array.isArray(filter.value) ? filter.value.map((value) => formatScalar(value)).join(", ") : formatScalar(filter.value);
  return `${filter.label || filter.column} ${operators[filter.operator] || String(filter.operator || "equals").replaceAll("_", " ")} ${operand}`;
}
