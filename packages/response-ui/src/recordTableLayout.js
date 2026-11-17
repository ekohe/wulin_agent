const plainText = (node) => typeof node?.value === "string" ? node.value : (node?.children || []).map(plainText).join("");
const fieldKey = (text) => text.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();

// Explicit host metadata enables this layout. Never infer a record table from
// business words, a generic two-column shape, or model-authored header names.
export function recordTableLayout({fieldLabels = []} = {}) {
  const known = new Set((Array.isArray(fieldLabels) ? fieldLabels : []).filter((label) => typeof label === "string").map(fieldKey));
  return (tree) => {
    function visit(node) {
      if (node.type === "table" && node.children.length > 1 && node.children.every((row) => row.children.length === 2)) {
        const rows = node.children.slice(1);
        const labels = rows.map((row) => fieldKey(plainText(row.children[0])));
        if (known.size && labels.every((label) => known.has(label)) && new Set(labels).size === labels.length) {
          const heading = plainText(node.children[0].children[1]);
          node.data = {...node.data, hProperties: {...node.data?.hProperties, "data-record-heading": heading}};
          node.children = [0, 1].map((column) => ({type: "tableRow", children: rows.map((row) => row.children[column])}));
          node.align = labels.map(() => null);
        }
      }
      node.children?.forEach(visit);
    }
    visit(tree);
  };
}
