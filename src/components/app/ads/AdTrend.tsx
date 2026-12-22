/** A small day by day line. A second, dashed line compares version B. */
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useTranslation } from 'react-i18next';
import { formatCompact } from '@/lib/ads/povr';

export interface TrendPoint { day: string; value: number; other?: number }

export function AdTrend({ points, name, otherName, format = formatCompact }: {
  points: TrendPoint[];
  name: string;
  otherName?: string;
  format?: (value: number) => string;
}) {
  const { i18n } = useTranslation();
  const label = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const axis = { fontSize: 11, fill: 'currentColor', opacity: 0.8 };
  return (
    <div className="ads-trend text-white">
      <ResponsiveContainer width="100%" height={180}>
        <LineChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.12} />
          <XAxis dataKey="day" tickFormatter={label} tick={axis} tickLine={false} axisLine={false} minTickGap={32} />
          <YAxis tickFormatter={format} tick={axis} tickLine={false} axisLine={false} width={44} />
          <Tooltip
            labelFormatter={(day) => label(String(day))} formatter={(value) => format(Number(value))}
            contentStyle={{ background: '#18181b', border: '1px solid rgb(255 255 255 / 0.14)', borderRadius: 10, fontSize: 12 }}
            itemStyle={{ color: '#fff' }} labelStyle={{ color: '#d4d4d8' }}
          />
          <Line dataKey="value" name={name} stroke="currentColor" strokeWidth={2} dot={false} isAnimationActive={false} />
          {otherName && <Line dataKey="other" name={otherName} stroke="currentColor" strokeOpacity={0.75} strokeWidth={2} strokeDasharray="5 5" dot={false} isAnimationActive={false} />}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
