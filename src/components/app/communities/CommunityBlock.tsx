import { useMemo, type ReactNode } from 'react';
import { chatBlock } from '@/lib/community-blocks';

export function CommunityBlock({ text, children }: { text: string; children: ReactNode }) {
  const block = useMemo(() => chatBlock(text), [text]);
  if (!block) return <>{children}</>;
  return (
    <div className="my-1 max-h-72 max-w-full overflow-auto rounded-lg border border-white/10 bg-black/20 text-sm text-zinc-100" tabIndex={0}>
      {block.kind === 'code' ? (
        <pre className="w-max min-w-full p-3 font-mono text-xs leading-5"><code>{block.body}</code></pre>
      ) : (
        <table className="w-full border-collapse">
          <thead className="bg-white/10">
            <tr>{block.rows[0].map((cell, i) => (
              <th scope="col" key={i} style={{ textAlign: block.align[i] }} className="px-3 py-2 font-semibold">{cell}</th>
            ))}</tr>
          </thead>
          <tbody>{block.rows.slice(1).map((row, r) => (
            <tr key={r} className="border-t border-white/10 even:bg-white/5">
              {row.map((cell, i) => (
                <td key={i} className="min-w-20 max-w-64 break-words px-3 py-1.5 align-top" style={{ textAlign: block.align[i] }}>{cell}</td>
              ))}
            </tr>
          ))}</tbody>
        </table>
      )}
    </div>
  );
}
