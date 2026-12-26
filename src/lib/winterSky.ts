// Shared by the Winter wallpaper and the Appearance sample on both clients.
export const winterSwatch = {
  page: '#071423', bento: 'rgba(12,32,53,0.78)', border: 'rgba(185,227,255,0.32)',
  line: '#eff9ff', faint: 'rgba(184,220,245,0.35)', accent: '#bae6fd',
};

export function snowCount(width: number, height: number) {
  return Math.min(230, Math.max(32, Math.round(width * height / 5400)));
}
