/**
 * Selected tab indicator: a short glowing line under the active tab
 * ("Beam"), in place of the glass box other tab rows use. It takes the tab's
 * own text colour, so every theme's ink (white on dark, near-black on light)
 * carries through. Light surfaces use a softer shadow.
 */
export function TabBeam({ rect, enableTransition, wide = false, drop = 0, thickness = 2 }: {
  rect: { x: number; y: number; width: number; height: number; ready: boolean };
  enableTransition: boolean;
  /** Under the whole tab name (Colourful's named tabs) instead of a short line. */
  wide?: boolean;
  /** Pixels to lower the line below the tab, onto the edge of the row around it. */
  drop?: number;
  /** Line thickness in px. */
  thickness?: number;
}) {
  if (!rect.ready) return null;
  const width = wide ? Math.max(16, Math.round(rect.width - 16)) : Math.max(16, Math.round(rect.width * 0.4));
  return (
    <div
      aria-hidden
      data-profile-tab-beam
      data-wide={wide || undefined}
      className="pointer-events-none absolute left-0 top-0 z-20 text-white [html[data-theme=light]_&]:[--profile-tab-glow:color-mix(in_srgb,currentColor_31%,transparent)] [html[data-system-tone=light]_&]:[--profile-tab-glow:color-mix(in_srgb,currentColor_31%,transparent)]"
      style={{
        width,
        height: thickness,
        borderRadius: thickness,
        background: 'currentColor',
        boxShadow: '0 0 10px var(--profile-tab-glow, currentColor), 0 0 2px var(--profile-tab-glow, currentColor)',
        transform: `translate(${rect.x + (rect.width - width) / 2}px, ${rect.y + rect.height - 1 - thickness + drop}px)`,
        transition: enableTransition
          ? 'transform 0.4s cubic-bezier(0.16, 1, 0.3, 1), width 0.4s cubic-bezier(0.16, 1, 0.3, 1)'
          : 'none',
      }}
    />
  );
}
