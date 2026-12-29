// A width change in a sheet containing universal resets can invalidate
// every element. Keep wide Tailwind utilities together in their own sheet.
// Only move simple utility classes. Leave component and theme rules in place.
export function splitWideUtilities(root) {
  const wide = [];
  for (const node of [...root.nodes]) {
    if (node.type !== 'atrule' || node.name !== 'media' ||
        !/^\(min-width:\s*(1280|1536|2200)px\)$/.test(node.params)) continue;
    if (!node.nodes?.length || !node.nodes.every(rule =>
      rule.type === 'rule' &&
      /^\.(?:xl|\\32 xl|min-\\\[2200px\\\])\\:[\w-]+$/.test(rule.selector)
    )) continue;
    wide.push(node.toString());
    node.remove();
  }
  return wide.join('');
}
