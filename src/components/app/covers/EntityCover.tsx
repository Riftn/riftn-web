/** The banner a community, shop, bounty or live gets when nobody added a picture. */
import type { CSSProperties } from 'react';
import { buildEntityCover, type CoverEntity, type EntityCoverSource } from '@/lib/entity-cover';
import { GeneratedCover, type CoverVariant } from './GeneratedCover';

export function EntityCover({ kind, source, ...rest }: { kind: CoverEntity; source: EntityCoverSource; tag?: string; variant?: CoverVariant; className?: string }) {
  return <GeneratedCover cover={buildEntityCover(kind, source)} {...rest} />;
}

const ROW_FADE: CSSProperties = {
  opacity: 0.45,
  maskImage: 'linear-gradient(to right, transparent 30%, black 70%)',
  WebkitMaskImage: 'linear-gradient(to right, transparent 30%, black 70%)',
};

/** The same art fading in from the right behind a row, where an uploaded banner would. */
export function EntityRowCover({ kind, id, title }: { kind: CoverEntity; id?: string | null; title?: string | null }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0" data-entity-cover style={ROW_FADE}>
      <EntityCover kind={kind} source={{ id, title }} variant="scene" />
    </div>
  );
}
