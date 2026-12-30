import { useTranslation } from 'react-i18next';
import { AD_SHAPES, type AdShapeId } from '@/lib/ads/ad-shapes';
import './ads-manager.css';

export function useShapeName() {
  const { t } = useTranslation();
  return (id: AdShapeId) => ({
    square: t('ads.shapeSquare', 'Square'),
    tall: t('ads.shapeTall', 'Tall'),
    wide: t('ads.shapeWide', 'Wide'),
    upright: t('ads.shapeUpright', 'Full height'),
  })[id];
}

/** The four shapes an ad can take. With `onPick` they are buttons that crop to a shape. */
export function AdSizes({ value, onPick, disabled }: { value?: AdShapeId | null; onPick?: (id: AdShapeId) => void; disabled?: boolean }) {
  const { t } = useTranslation();
  const name = useShapeName();
  const Tag = onPick ? 'button' : 'div';
  return (
    <div className="ads-sizes" role={onPick ? 'group' : undefined} aria-label={onPick ? t('ads.shape', 'Shape') : undefined}>
      {AD_SHAPES.map(({ id, ratio, size }) => (
        <Tag key={id} {...(onPick && { type: 'button' as const, disabled, 'aria-pressed': value === id, onClick: () => onPick(id) })}>
          <i aria-hidden><span style={ratio > 1 ? { width: 26, height: 26 / ratio } : { height: 26, width: 26 * ratio }} /></i>
          <b>{name(id)}</b>
          <small>{size}</small>
        </Tag>
      ))}
    </div>
  );
}
