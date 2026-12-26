/**
 * Keep the boot skeleton's small stylesheet in its original cascade position.
 * Leave the asset intact for routes that import it independently. Relative URLs
 * would resolve against the document after inlining, so keep those external.
 */
export function inlineStartupStyle(
  html: string,
  read: (file: string) => string | undefined,
): string {
  return html.replace(
    /<link rel="stylesheet" crossorigin href="\/(assets\/startup-boundary-[\w.-]+\.css)">/g,
    (link, file: string) => {
      const css = read(file);
      if (!css || css.length > 8192 || /<\/style|@import|url\s*\(|image-set\s*\(/i.test(css)) return link;
      return '<style data-startup-boundary>' + css + '</style>';
    },
  );
}
