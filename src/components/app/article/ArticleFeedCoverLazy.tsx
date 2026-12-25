import { lazy, Suspense, type ComponentProps } from 'react';
import type { ArticleFeedCover as Cover } from './ArticleFeedCover';
const Body = lazy(() => import('./ArticleFeedCover').then(m => ({ default: m.ArticleFeedCover })));
export function ArticleFeedCover(props: ComponentProps<typeof Cover>) {
  // The same size as the cover it stands in for, so the posts below stay put.
  const box = props.coverUrl ? 'aspect-[16/10] sm:aspect-[1.91/1]' : 'min-h-[78px]';
  return <Suspense fallback={
    <div className="space-y-3">
      <div className={`${box} flex items-end overflow-hidden rounded-2xl bg-white/5 p-4`}><p>{props.title}</p></div>
      {props.children}
      <div aria-hidden="true" className="h-[33.5px]" />
    </div>
  }>
    <Body {...props} />
  </Suspense>;
}
