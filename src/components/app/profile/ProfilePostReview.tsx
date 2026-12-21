import { useEffect, useRef } from 'react';
import type { ReviewContext } from '../../../lib/profile-post-review';
import { usePostReview } from './usePostReview';
import './profile-post-review.css';

export function ProfilePostReview({ context }: { context: ReviewContext }) {
  if (!context.viewer || context.viewer.toLowerCase() !== context.profile.toLowerCase()) return null;
  return <ReviewSession key={context.viewer.toLowerCase()} context={context} />;
}

function ReviewSession({ context }: { context: ReviewContext }) {
  const { active, reviewing, ids, rows, toggle, start, cancel, back, review } = usePostReview(context);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const node = dialog.current;
    if (!active || !node) return;
    node.showModal();
    return () => node.close();
  }, [active]);
  useEffect(() => {
    if (active) heading.current?.focus();
  }, [active, reviewing]);

  if (!active && !rows.length) return null;
  return (
    <div className="profile-review">
      <button type="button" onClick={start} aria-haspopup="dialog">Select posts</button>
      {active && (
        <dialog ref={dialog} aria-labelledby="profile-review-title" onCancel={cancel}>
          <div className="pr-body">
            <header>
              <h2 id="profile-review-title" tabIndex={-1} ref={heading}>{reviewing ? 'Review posts' : 'Select posts'}</h2>
              <button type="button" onClick={cancel}>Cancel</button>
            </header>
            <p>{reviewing ? 'In selection order. No posts will be deleted.' : 'Choose from your loaded posts. Select again to deselect.'}</p>
            <div className="pr-list" key={String(reviewing)}>
              {!rows.length && <p>No posts available</p>}
              {rows.map(({ id, title, kind }, index) => {
                const checked = ids.has(id);
                const label = title.trim() || 'Untitled post';
                return (
                  <button type="button" key={id} role="checkbox" aria-checked={checked}
                    aria-label={`${label}, ${kind}, post ${id}`} onClick={event => {
                      if (reviewing) {
                        const row = event.currentTarget;
                        ((row.nextElementSibling ?? row.previousElementSibling) as HTMLElement | null)?.focus();
                      }
                      toggle(id);
                    }}>
                    <span aria-hidden="true">{reviewing ? index + 1 : checked ? '✓' : ''}</span>
                    <span><strong>{label}</strong><small>{kind} · #{id}</small></span>
                    {reviewing && <b>Deselect</b>}
                  </button>
                );
              })}
            </div>
            <footer>
              <span role="status">{ids.size} selected</span>
              <button type="button" disabled={!ids.size} onClick={reviewing ? back : review}>
                {reviewing ? 'Back to selection' : 'Review'}
              </button>
            </footer>
          </div>
        </dialog>
      )}
    </div>
  );
}
