/** A small day by day line. A second, dashed line compares version B. */
import { useId } from 'react';
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useTranslation } from 'react-i18next';
import { formatCompact } from '@/lib/ads/povr';

export interface TrendPoint { day: string; value: number; other?: number }

export function AdTrend({ points, name, otherName, format = formatCompact, fill }: {
  points: TrendPoint[];
  name: string;
  otherName?: string;
  format?: (value: number) => string;
  /** Shade the space under the line. */
  fill?: boolean;
}) {
  const shade = useId();
  const { i18n } = useTranslation();
  const label = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const axis = { fontSize: 11, fill: 'currentColor', opacity: 0.8 };
  return (
    <div className="ads-trend text-white">
      <ResponsiveContainer width="100%" height={180}>
        <ComposedChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.12} />
          <XAxis dataKey="day" tickFormatter={label} tick={axis} tickLine={false} axisLine={false} minTickGap={32} />
          <YAxis tickFormatter={format} tick={axis} tickLine={false} axisLine={false} width={44} />
          <Tooltip
            labelFormatter={(day) => label(String(day))} formatter={(value) => format(Number(value))}
            contentStyle={{ background: '#18181b', border: '1px solid rgb(255 255 255 / 0.14)', borderRadius: 10, fontSize: 12 }}
            itemStyle={{ color: '#fff' }} labelStyle={{ color: '#d4d4d8' }}
          />
          {fill && (
            <>
              <defs>
                <linearGradient id={shade} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="currentColor" stopOpacity={0.24} />
                  <stop offset="1" stopColor="currentColor" stopOpacity={0} />
                </linearGradient>
              </defs>
              <Area dataKey="value" stroke="none" fill={`url(#${shade})`} tooltipType="none" isAnimationActive={false} />
            </>
          )}
          <Line dataKey="value" name={name} stroke="currentColor" strokeWidth={2} dot={false} isAnimationActive={false} />
          {otherName && <Line dataKey="other" name={otherName} stroke="currentColor" strokeOpacity={0.75} strokeWidth={2} strokeDasharray="5 5" dot={false} isAnimationActive={false} />}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
