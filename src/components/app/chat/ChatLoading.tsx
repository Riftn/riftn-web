/** Use the inbox's row selectors so cards, separators and photo corners follow the active theme. */
export function InboxRows({ count = 6 }: { count?: number }) {
  return (
    <div aria-hidden="true" className="overflow-hidden pointer-events-none">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} data-chat-list-row className="flex items-center gap-3 p-4">
          <div data-chat-row-avatar className="theme-skeleton w-12 h-12 shrink-0 rounded-avatar" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-center justify-between">
              <div className="theme-skeleton h-3.5 rounded-md" style={{ width: ['41%', '32%', '48%'][i % 3] }} />
              <div className="theme-skeleton h-2.5 w-8 rounded" />
            </div>
            <div className="theme-skeleton h-3 rounded" style={{ width: ['72%', '88%', '58%'][i % 3] }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ThreadLoading() {
  return (
    <div aria-hidden="true" className="flex min-h-0 flex-1 flex-col justify-end gap-3 overflow-hidden p-4">
      {['52%', '35%', '65%', '45%', '30%'].map((width, i) => (
        <div key={width} style={{ width }} className={`theme-skeleton max-w-sm shrink-0 rounded-[20px] ${i === 2 ? 'h-16' : 'h-10'} ${i % 2 ? 'self-end rounded-br' : 'self-start rounded-bl'}`} />
      ))}
    </div>
  );
}
