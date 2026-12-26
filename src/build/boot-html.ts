// Only trim full-line author notes from the source head, before Vite
// inserts route data or prerendered HTML. Keep the line breaks for ASI.
export function compactBootHead(html: string) {
  const end = html.indexOf('</head>');
  if (end < 0) return html;
  const head = html.slice(0, end).replace(/<script(?: data-look)?>[\s\S]*?<\/script>|<!--[\s\S]*?-->/g, block => {
    if (block.startsWith('<!--')) {
      return /^<!-- [A-Z]/.test(block) && block.includes('\n') ? '' : block;
    }
    const trimmed = block.replace(/^[ \t]*\/\/[^\r\n]*/gm, '');
    // Keep multi-line strings, template literals and block comments intact.
    return /[\x60]|\\\r?\n|\/\*/.test(trimmed.replace(/\/\*[^\r\n]*?\*\//g, '')) ? block : trimmed;
  });
  return head + html.slice(end);
}
