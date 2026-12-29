import { useTranslation as _useCopy } from 'react-i18next';
import { guideTable } from '@/lib/guide-table';
import { ScrollTable } from '@/components/docs/ScrollTable';
import React from 'react';
import { figureSizes } from './figureSizes.generated';
import { createSanitizedHtml, processLineForHtml } from './contentUtils';

interface BlockRendererProps {
  block: string;
  index: number;
}

export const BlockRenderer: React.FC<BlockRendererProps> = ({ block, index }) => {
  const { t: _copy } = _useCopy();
  block = block.trim();
  if (!block) return null;
  
  // The strategic-shift post used to be rendered here as a slab of hardcoded
  // JSX keyed off window.location.pathname: block 0 returned the markup below
  // and every other block returned null, so the post's own markdown was
  // discarded in the SPA while the SEO worker served the real thing from
  // blog-content/. Bot and browser therefore showed different articles.
  //
  // The content that lived here — the L2-centric scaling argument, Base's fee
  // and adoption numbers, Solana on the roadmap, and where the freed capacity
  // goes — is now in the post's markdown (src/data/milestones/2025.ts), so the
  // two agree and the copy is editable without touching a component.

  const lines = block.split('\n');
  const firstLine = lines[0].trim();

  const table = guideTable(lines);
  if (table) {
    return (
      <ScrollTable className="my-6 rounded-xl border border-border">
        <table className="m-0 w-full text-left text-sm">
          <thead className="bg-muted"><tr>{table.head.map((cell, i) => (
            <th key={i} scope="col" className="p-3 font-semibold">{cell}</th>
          ))}</tr></thead>
          <tbody>{table.body.map((row, i) => (
            <tr key={i} className="border-t border-border align-top">
              <th scope="row" className="p-3 font-medium">{row[0]}</th>
              {row.slice(1).map((cell, j) => <td key={j} className="p-3">{cell}</td>)}
            </tr>
          ))}</tbody>
        </table>
      </ScrollTable>
    );
  }

  // Headers
  //
  // `# ` stays suppressed deliberately: BlogPostHeader already renders the post
  // title, and the old milestone template emitted `# ${title}` as its first
  // block, so honouring it would print the title twice.
  //
  // `## ` returning null was NOT deliberate. 37 published posts write their
  // section headings as `## ` — the SEO guides among them — and every one was
  // dropped here, together with any body text sharing the block. The crawler
  // pipeline does not drop them: generate-blog-manifest.mjs renders `## ` to
  // <h3>, so Googlebot received a structured article while a reader got one
  // undifferentiated wall of text. 165 headings were invisible to humans only.
  if (firstLine.startsWith('# ')) {
    return null;
  }
  if (firstLine.startsWith('## ')) {
    const heading = <h2 key={`${index}-h`} className="text-2xl font-bold text-royal-blue mb-4 mt-10 font-exo">{firstLine.slice(3)}</h2>;
    const remainingLines = lines.slice(1).join('\n').trim();
    if (remainingLines) {
      const processedContent = processLineForHtml(remainingLines.replace(/\n/g, ' '));
      const paragraph = <p key={`${index}-p`} className="text-royal-blue/80 mb-4 leading-relaxed font-exo" dangerouslySetInnerHTML={createSanitizedHtml(processedContent)} />;
      return [heading, paragraph];
    }
    return heading;
  }
  if (firstLine.startsWith('#### ')) {
    const heading = <h4 key={`${index}-h`} className="text-lg font-bold text-royal-blue mb-2 mt-6 font-exo">{firstLine.slice(5)}</h4>;
    const remainingLines = lines.slice(1).join('\n').trim();
    if (remainingLines) {
      const processedContent = processLineForHtml(remainingLines.replace(/\n/g, ' '));
      const paragraph = <p key={`${index}-p`} className="text-royal-blue/80 mb-4 leading-relaxed font-exo" dangerouslySetInnerHTML={createSanitizedHtml(processedContent)} />;
      return [heading, paragraph];
    }
    return heading;
  }
  if (firstLine.startsWith('### ')) {
    const heading = <h3 key={`${index}-h`} className="text-xl font-bold text-royal-blue mb-3 mt-8 font-exo">{firstLine.slice(4)}</h3>;
    const remainingLines = lines.slice(1).join('\n').trim();
    if (remainingLines) {
      const processedContent = processLineForHtml(remainingLines.replace(/\n/g, ' '));
      const paragraph = <p key={`${index}-p`} className="text-royal-blue/80 mb-4 leading-relaxed font-exo" dangerouslySetInnerHTML={createSanitizedHtml(processedContent)} />;
      return [heading, paragraph];
    }
    return heading;
  }

  // Image tag
  if (firstLine.startsWith('![')) {
    const match = firstLine.match(/!\[(.*?)\]\((.*?)\)/);
    if (match) {
      const altAndStyle = match[1];
      const src = match[2];
      const parts = altAndStyle.split('|');
      const alt = parts[0].trim();
      const style = parts.length > 1 ? parts[1].trim() : 'default';
      if (/\.(?:mp4|webm)$/i.test(src)) {
        // `![Caption|/poster.jpg](/clip.mp4)`: the part after the bar is the poster.
        return (
          <video
            key={index}
            src={src}
            poster={style.startsWith('/') ? style : undefined}
            title={alt}
            aria-label={alt}
            controls
            muted
            loop
            playsInline
            preload="metadata"
            className="w-full h-auto rounded-2xl my-8 shadow-md"
          />
        );
      }
      if (style === 'avatar') {
        return <img key={index} src={src} alt={alt} className="w-24 h-24 rounded-full object-cover my-6 mx-auto block shadow-md" />;
      }
      const size = figureSizes[src];
      return (
        <img
          key={index}
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          width={size?.[0]}
          height={size?.[1]}
          style={size ? undefined : { aspectRatio: src.startsWith('/media/creator-guides/screen-') ? 'auto 9 / 19' : 'auto 16 / 9' }}
          className={src.startsWith('/media/creator-guides/screen-')
            ? 'block mx-auto w-full max-w-sm h-auto rounded-2xl my-8 shadow-md'
            : 'w-full h-auto rounded-2xl my-8 shadow-md'}
        />
      );
    }
  }

  // Quote. The ranking guides keep their disclosure in one, and it used to
  // reach readers as a paragraph starting with a stray ">".
  if (lines.every(line => line.trim().startsWith('>'))) {
    const quote = processLineForHtml(lines.map(line => line.trim().replace(/^>\s?/, '')).join(' '));
    return (
      <blockquote
        key={index}
        className="border-s-4 border-royal-blue/40 ps-4 my-6 text-lg text-royal-blue leading-relaxed font-exo"
        dangerouslySetInnerHTML={createSanitizedHtml(quote)}
      />
    );
  }

  // Unordered List
  if (lines.every(line => line.trim().startsWith('- ') || line.trim().startsWith('• '))) {
    return (
      <ul key={index} className="list-disc list-outside space-y-2 mb-4 font-exo text-royal-blue/80 pl-6">
        {lines.map((item, i) => {
          const content = item.trim().slice(2);
          const processedContent = processLineForHtml(content);
          return <li key={i} dangerouslySetInnerHTML={createSanitizedHtml(processedContent)} />;
        })}
      </ul>
    );
  }

  // Ordered List
  if (lines.every(line => /^\d+\./.test(line.trim()))) {
    return (
      <ol key={index} className="list-decimal list-outside space-y-2 mb-4 font-exo text-royal-blue/80 pl-6">
        {lines.map((item, i) => {
          const content = item.trim().replace(/^\d+\.\s/, '');
          const processedContent = processLineForHtml(content);
          return <li key={i} dangerouslySetInnerHTML={createSanitizedHtml(processedContent)} />;
        })}
      </ol>
    );
  }

  // Check if this is the Riftn Card blog post and add silver card image after Card Variants
  if (window.location.pathname.includes('off-ramp-service-revealed-dehub-card-coming-soon')) {
    // Add silver card image after "💳 Each card is designed with crypto users in mind" paragraph
    if (block.includes('💳 Each card is designed with crypto users in mind')) {
      const processedContent = processLineForHtml(block.replace(/\n/g, ' '));
      return [
        <p key={index} className="text-royal-blue/80 mb-4 leading-relaxed font-exo" dangerouslySetInnerHTML={createSanitizedHtml(processedContent)} />,
        <div key={`${index}-card-image`} className="my-8 rounded-xl overflow-hidden">
          <img 
            src="/media/82928389-9659-4117-8bbe-351a68241694.png" 
            alt={_copy("copy.58b616dd23f3", { defaultValue: "Riftn Card in premium silver finish showcasing modern crypto payment solution" })} 
            className="w-full h-auto object-cover"
          />
        </div>
      ];
    }

    // Add new card image near the end of the blog post (2 paragraphs from bottom)
    if (block.includes('This is just the beginning of our comprehensive financial services ecosystem')) {
      const processedContent = processLineForHtml(block.replace(/\n/g, ' '));
      return [
        <p key={index} className="text-royal-blue/80 mb-4 leading-relaxed font-exo" dangerouslySetInnerHTML={createSanitizedHtml(processedContent)} />,
        <div key={`${index}-card-stack-image`} className="my-8 rounded-xl overflow-hidden">
          <img 
            src="/media/dd33f339-f2d6-46ac-9e87-98b96f3060ca.png" 
            alt={_copy("copy.c321934d39bd", { defaultValue: "Stack of Riftn Cards showing multiple card variants in elegant presentation" })} 
            className="w-full h-auto object-cover"
          />
        </div>
      ];
    }
  }

  // Check for flagship game blog post and add airdrop calculator
  if (window.location.pathname.includes('dehub-flagship-game-launch-partner-airdrop')) {
    // If this is the paragraph containing the calculator link
    if (block.includes('Check your allocations here: https://lastchadstanding.com/docs#airdrop-calculator')) {
      return [
        <div key={`${index}-airdrop-calculator`} className="my-8 rounded-xl overflow-hidden">
          <img 
            src="/media/79082851-6427-4cc2-847b-a7780deb8f44.png" 
            alt={_copy("copy.39e5bdc9314b", { defaultValue: "Riftn Airdrop Calculator interface showing allocation calculations" })} 
            className="w-full h-auto object-cover"
          />
        </div>,
        <p key={`${index}-calculator-text`} className="text-royal-blue/80 mb-4 leading-relaxed font-exo">{_copy("copy.82796857359a", { defaultValue: "Check your allocations here: " })}<a href="https://lastchadstanding.com/docs#airdrop-calculator" target="_blank" rel="noopener noreferrer" className="text-middle-blue hover:text-royal-blue transition-colors underline">https://lastchadstanding.com/docs#airdrop-calculator</a>
        </p>
      ];
    }
    // If this is the paragraph containing "The last Chad always stands tall"
    if (block.includes('The last Chad always stands tall')) {
      const processedContent = processLineForHtml(block.replace(/\n/g, ' '));
      return [
        <p key={index} className="text-royal-blue/80 mb-4 leading-relaxed font-exo" dangerouslySetInnerHTML={createSanitizedHtml(processedContent)} />,
        <div key={`${index}-airdrop-calculator`} className="my-8 rounded-xl overflow-hidden">
          <img 
            src="/media/d306700c-5d81-4ec5-8010-864d72d705a2.png" 
            alt={_copy("copy.39e5bdc9314b", { defaultValue: "Riftn Airdrop Calculator interface showing allocation calculations" })} 
            className="w-full h-auto object-cover"
          />
        </div>,
        <p key={`${index}-calculator-text`} className="text-royal-blue/80 mb-4 leading-relaxed font-exo">{_copy("copy.82796857359a", { defaultValue: "Check your allocations here: " })}<a href="https://lastchadstanding.com/docs#airdrop-calculator" target="_blank" rel="noopener noreferrer" className="text-middle-blue hover:text-royal-blue transition-colors underline">https://lastchadstanding.com/docs#airdrop-calculator</a>
        </p>
      ];
    }
  }

  // Default to paragraph
  const processedContent = processLineForHtml(block.replace(/\n/g, ' '));
  return <p key={index} className="text-royal-blue/80 mb-4 leading-relaxed font-exo" dangerouslySetInnerHTML={createSanitizedHtml(processedContent)} />;
};
