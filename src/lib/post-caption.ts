const flat = (text: string) => text.replace(/\s+/g, ' ').trim();

/** An untitled post is stored with the start of its text, often ending in "...", as its name. That is not a title. */
export function displayPostTitle(title: string | null | undefined, description: string | null | undefined): string {
  const trimmedTitle = title?.trim() || '';
  if (!trimmedTitle) return '';
  const start = flat(trimmedTitle.replace(/\s*(?:…|\.{3})$/, '')) || trimmedTitle;
  return flat(description ?? '').startsWith(start) ? '' : trimmedTitle;
}

/** Blank lines squeezed to one break, so three preview lines carry text. */
export function squeezeBlankLines(text: string): string {
  return text.replace(/\r\n/g, '\n').replace(/\n[ \t]*\n+/g, '\n');
}
