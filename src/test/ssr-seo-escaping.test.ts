import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// The function file imports from esm.sh, so its page builder is lifted out and run alone.
const file = readFileSync('supabase/functions/ssr-seo/index.ts', 'utf8');
const source = file.slice(file.indexOf('function attr('), file.indexOf('function build404Html('));
const generateMetaHTML = new Function(
  'ensureAbsoluteUrl', 'getMimeType', 'getVideoMimeType', 'appUrl', 'APP_URL',
  `${ts.transpile(source, { target: ts.ScriptTarget.ES2022 })}; return generateMetaHTML;`,
)((u: string) => u, () => 'image/png', () => 'video/mp4', (u: string) => u, 'https://riftn.com') as (data: Record<string, unknown>) => string;

describe('server-rendered page text', () => {
  const bio = 'hi </script><script>document.title="x"</script>';
  const html = generateMetaHTML({
    title: bio, description: bio, isBot: false,
    image: 'https://cdn.example/a.png"><script>1</script>',
    url: "https://riftn.com/mal';1//</script>",
    jsonLd: { '@type': 'Person', description: bio },
  });
  const doc = new DOMParser().parseFromString(html, 'text/html');

  it('adds no scripts beyond its own two', () => {
    expect(doc.querySelectorAll('script')).toHaveLength(2);
  });

  it('keeps the original text and addresses readable', () => {
    expect(JSON.parse(doc.querySelector('script[type="application/ld+json"]')!.textContent!).description).toBe(bio);
    expect(doc.querySelector('link[rel=canonical]')!.getAttribute('href')).toBe("https://riftn.com/mal';1//</script>");
  });
});
