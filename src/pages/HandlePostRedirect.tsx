/**
 * riftn.com/<handle>/<title> inside the app. The worker answers a fresh visit
 * with a 301; this covers links followed without a page load. It opens the
 * creator's post at its one canonical address, or the not-found page.
 */
import { useEffect, useState } from 'react';
import { Navigate, useLocation, useParams } from 'react-router-dom';
import { resolveHandlePostLink } from '@/lib/api/dehub/content';
import NotFound from './NotFound';

const SLUG = /^[a-z0-9][a-z0-9-]{0,120}$/;

export default function HandlePostRedirect() {
  const { username = '', postSlug = '' } = useParams();
  const { search } = useLocation();
  const slug = postSlug.toLowerCase();
  const valid = SLUG.test(slug) && /[a-z]/.test(slug);
  const [target, setTarget] = useState<string | null | undefined>(valid ? undefined : null);

  useEffect(() => {
    if (!valid) return;
    let live = true;
    void resolveHandlePostLink(username.replace(/^@/, ''), slug).then((r) => {
      if (live) setTarget(r?.articleSlug ?? null);
    });
    return () => { live = false; };
  }, [username, slug, valid]);

  if (target === undefined) {
    return (
      <div aria-busy="true" className="min-h-[60dvh] w-full px-4 py-16">
        <div aria-hidden="true" className="mx-auto max-w-xl space-y-4">
          <div className="theme-skeleton h-10 w-2/3 rounded-xl" />
          <div className="theme-skeleton h-48 w-full rounded-xl" />
        </div>
      </div>
    );
  }
  if (target === null) return <NotFound />;
  return <Navigate to={`/app/post/${encodeURIComponent(target)}${search}`} replace />;
}
