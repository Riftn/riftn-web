/**
 * React copies every letter typed into a controlled text box into the box's
 * default text as well, which is a child node. The stylesheet has :has() rules
 * watching the page, so each letter restyled all of it: a tenth of a second on
 * a laptop, felt as a stuttering box, and worse while broadcasting. The copy
 * only matters to a form reset, so it waits until the box is not being typed in.
 */
export function installQuietTextareas(): void {
  const proto = window.HTMLTextAreaElement?.prototype;
  const native = proto && Object.getOwnPropertyDescriptor(proto, 'defaultValue');
  if (!native?.set || !native.configurable) return;
  const { set } = native;
  Object.defineProperty(proto, 'defaultValue', {
    ...native,
    set(this: HTMLTextAreaElement, text: string) {
      if (this.ownerDocument.activeElement !== this) set.call(this, text);
    },
  });
}
