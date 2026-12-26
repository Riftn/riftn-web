/**
 * StreamWich looks: the four skins players buy with coins, and the sandwich
 * drawn in each. Shared by the Arcade page and the live meter chip, so the chip
 * on a stream wears the skin its streamer picked.
 *
 * Each skin keeps its own colours in every Riftn theme, like a cabinet in an
 * arcade, so every colour here is set inline.
 */
import { useId } from 'react';
import type { StreamWichSkin } from '@/lib/api/dehub/games';

export interface SwSkin {
  id: StreamWichSkin;
  name: string;
  dark: boolean;
  bg: string;
  panel: string;
  panelEdge: string;
  ink: string;
  dim: string;
  faint: string;
  accent: string;
  accent2: string;
  buttonBg: string;
  buttonInk: string;
  glow: string;
  field: string;
  bread: [string, string];
  cheese: string;
  tomato: string;
  lettuce: string;
  outline: string;
}

export const SW_SKINS: Record<StreamWichSkin, SwSkin> = {
  classic: {
    id: 'classic',
    name: 'Classic',
    dark: true,
    bg: 'linear-gradient(180deg, #17120d 0%, #0d0a07 100%)',
    panel: 'linear-gradient(180deg, rgba(38,30,21,0.96) 0%, rgba(22,17,12,0.96) 100%)',
    panelEdge: 'rgba(245,183,74,0.22)',
    ink: '#fff6e8',
    dim: '#e0cdb0',
    faint: '#b9a483',
    accent: '#f5b74a',
    accent2: '#ff7a59',
    buttonBg: '#f5b74a',
    buttonInk: '#1b1206',
    glow: 'none',
    field: 'rgba(0,0,0,0.35)',
    bread: ['#f2c27a', '#c9853a'],
    cheese: '#ffd34d',
    tomato: '#ef4b3c',
    lettuce: '#7ccf4e',
    outline: '#5a3816',
  },
  paper: {
    id: 'paper',
    name: 'Paper',
    dark: false,
    bg: 'repeating-linear-gradient(180deg, #f6f0e3 0px, #f6f0e3 27px, #e3dccb 28px)',
    panel: '#fbf8f1',
    panelEdge: '#1d1a16',
    ink: '#1d1a16',
    dim: '#3d372f',
    faint: '#5a5148',
    accent: '#c7381f',
    accent2: '#1d4fa3',
    buttonBg: '#1d1a16',
    buttonInk: '#fbf8f1',
    glow: 'none',
    field: '#ffffff',
    bread: ['#fbf8f1', '#efe6d2'],
    cheese: '#fbf8f1',
    tomato: '#fbf8f1',
    lettuce: '#fbf8f1',
    outline: '#1d1a16',
  },
  neon: {
    id: 'neon',
    name: 'Neon',
    dark: true,
    bg: 'radial-gradient(120% 80% at 50% 0%, #0b1f17 0%, #04070a 60%)',
    panel: 'linear-gradient(180deg, rgba(6,20,15,0.95) 0%, rgba(3,9,8,0.95) 100%)',
    panelEdge: 'rgba(57,255,136,0.35)',
    ink: '#eafff3',
    dim: '#b4e8cd',
    faint: '#86bba0',
    accent: '#39ff88',
    accent2: '#00e5ff',
    buttonBg: '#39ff88',
    buttonInk: '#02140a',
    glow: '0 0 8px rgba(57,255,136,0.75), 0 0 20px rgba(57,255,136,0.35)',
    field: 'rgba(0,0,0,0.5)',
    bread: ['#04130d', '#04130d'],
    cheese: '#04130d',
    tomato: '#04130d',
    lettuce: '#04130d',
    outline: '#39ff88',
  },
  synthwave: {
    id: 'synthwave',
    name: 'Synthwave',
    dark: true,
    bg: 'linear-gradient(180deg, #0b0120 0%, #1f0a3d 45%, #3a0d5e 100%)',
    panel: 'linear-gradient(180deg, rgba(43,15,82,0.96) 0%, rgba(20,4,46,0.96) 100%)',
    panelEdge: 'rgba(255,43,214,0.3)',
    ink: '#ffffff',
    dim: '#ecd3ff',
    faint: '#c3a4e4',
    accent: '#ff2bd6',
    accent2: '#2de2ff',
    buttonBg: '#ff2bd6',
    buttonInk: '#1d0029',
    glow: '0 0 8px rgba(255,43,214,0.85), 0 0 22px rgba(255,43,214,0.45)',
    field: 'rgba(10,0,26,0.55)',
    bread: ['#ffd23f', '#ff2bd6'],
    cheese: '#ffd23f',
    tomato: '#ff2bd6',
    lettuce: '#2de2ff',
    outline: '#2b0a4f',
  },
};

export const SKIN_ORDER: StreamWichSkin[] = ['classic', 'paper', 'neon', 'synthwave'];
export const skinOf = (id: string | null | undefined): SwSkin => SW_SKINS[(id as StreamWichSkin) ?? 'classic'] ?? SW_SKINS.classic;

/** The sandwich: two buns with a play button baked in, cheese, tomato and lettuce. */
export function SandwichArt({ skin, size = 160, live = false }: { skin: SwSkin; size?: number; live?: boolean }) {
  const id = useId().replace(/:/g, '');
  const sw = skin.id === 'neon' ? 3 : 2.5;
  const glow = skin.id === 'neon' ? `drop-shadow(0 0 6px ${skin.accent})` : skin.id === 'synthwave' ? 'drop-shadow(0 0 14px rgba(255,43,214,0.55))' : undefined;
  return (
    <svg viewBox="0 0 200 170" width={size} height={(size * 170) / 200} aria-hidden style={{ filter: glow }}>
      <defs>
        <linearGradient id={`bun-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={skin.bread[0]} />
          <stop offset="100%" stopColor={skin.bread[1]} />
        </linearGradient>
      </defs>
      {/* bottom bun */}
      <rect x="22" y="128" width="156" height="26" rx="13" fill={`url(#bun-${id})`} stroke={skin.outline} strokeWidth={sw} />
      {/* lettuce */}
      <path d="M18 120 q10 -12 20 0 q10 -12 20 0 q10 -12 20 0 q10 -12 20 0 q10 -12 20 0 q10 -12 20 0 q10 -12 20 0 q10 -12 22 0 l0 10 l-162 0 z" fill={skin.lettuce} stroke={skin.id === 'neon' ? skin.accent2 : skin.outline} strokeWidth={sw} strokeLinejoin="round" />
      {/* tomato */}
      <rect x="30" y="100" width="140" height="16" rx="8" fill={skin.tomato} stroke={skin.id === 'neon' ? '#ff4d6d' : skin.outline} strokeWidth={sw} />
      {/* cheese, with its drip */}
      <path d="M24 86 h152 l-14 14 l-8 16 l-8 -16 l-122 0 z" fill={skin.cheese} stroke={skin.id === 'neon' ? '#ffe14d' : skin.outline} strokeWidth={sw} strokeLinejoin="round" />
      {/* top bun */}
      <path d="M20 86 C20 30 180 30 180 86 Z" fill={`url(#bun-${id})`} stroke={skin.outline} strokeWidth={sw} strokeLinejoin="round" />
      {/* seeds */}
      {[[62, 56], [90, 46], [118, 50], [142, 62], [76, 72], [128, 74]].map(([x, y], i) => (
        <ellipse key={i} cx={x} cy={y} rx="4" ry="2.2" fill={skin.id === 'paper' ? skin.outline : skin.id === 'neon' ? skin.accent : '#fff3d6'} opacity={skin.id === 'paper' ? 0.55 : 0.85} transform={`rotate(${(i % 3) * 20 - 20} ${x} ${y})`} />
      ))}
      {/* play button baked into the bun */}
      <circle cx="100" cy="60" r="15" fill={live ? skin.accent : skin.id === 'paper' ? '#fbf8f1' : 'rgba(0,0,0,0.25)'} stroke={skin.id === 'paper' ? skin.outline : skin.accent} strokeWidth={sw} />
      <path d="M95 52 L109 60 L95 68 Z" fill={live ? skin.buttonInk : skin.id === 'paper' ? skin.outline : skin.accent} />
    </svg>
  );
}
