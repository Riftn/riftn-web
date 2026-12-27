import type { CSSProperties } from 'react';

const metallicBg =
  'linear-gradient(135deg, rgba(255,255,255,0.92) 0%, rgba(228,228,231,0.85) 22%, rgba(161,161,170,0.75) 50%, rgba(212,212,216,0.85) 78%, rgba(255,255,255,0.92) 100%)';

const INK_KEY_STYLE: CSSProperties = { background: '#111114', color: '#ffffff' };

const metallicStyle: CSSProperties = {
  backgroundImage: metallicBg,
  backgroundColor: 'rgba(228,228,231,0.6)',
  backdropFilter: 'blur(14px) saturate(160%)',
  WebkitBackdropFilter: 'blur(14px) saturate(160%)',
  boxShadow:
    'inset 0 1px 0 rgba(255,255,255,0.9), inset 0 -1px 0 rgba(0,0,0,0.12), 0 4px 18px rgba(0,0,0,0.35)',
};

const flatKey: CSSProperties = { background: '#f1f1f1', color: '#101010' };

export function planKey(theme: string, ink = false): CSSProperties {
  if (ink) return INK_KEY_STYLE;
  return theme === 'immersive' ? flatKey : metallicStyle;
}
