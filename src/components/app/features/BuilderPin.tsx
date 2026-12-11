
export function BuilderPin({ rank, size = 32 }: { rank: number; size?: number }) {
  const metal = ['#e9bd68', '#e0e4ec', '#da9871'][rank - 1] ?? '#bac3c7';
  const glyphSize = Math.min(44, 85 / String(rank).length);
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-label={`Builder #${rank}`} role="img">
      <path d="M50 3 94 27v46L50 97 6 73V27Z" fill={metal} />
      <path d="M50 8 89 30v40L50 91 11 70V30Z" fill="#27292c" stroke="#56595e" strokeWidth={2} />
      <path d="M18 65V33l32-18 31 17" fill="none" stroke={metal} strokeWidth={1.2} />
      <text x="50" y="65" textAnchor="middle" fontFamily="serif" fontWeight="bold" fontSize={glyphSize} fill={metal}>{rank}</text>
    </svg>
  );
}
