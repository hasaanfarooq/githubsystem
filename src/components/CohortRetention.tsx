'use client';
import { useState, useMemo, type CSSProperties, type ReactNode } from 'react';

export interface Cohort {
  label: string;
  size: number;
  retention: number[];
  counts?: number[];
}

export interface CohortRetentionProps {
  theme?: 'dark' | 'light';
  accent?: string;
  title?: string;
  cohorts?: Cohort[];
  columnLabels?: string[];
  mode?: '%' | 'users';
  periodLabel?: string;
  highlight?: number;
  defaultWeeks?: number;
  onModeChange?: (mode: '%' | 'users') => void;
  className?: string;
}

function sampleCohorts(): Cohort[] {
  const labels = ['Week 1', 'Week 2', 'Week 3', 'Week 4'];
  return labels.map((label, i) => {
    const n = labels.length - i;
    const quality = 0.9 + ((i * 37) % 11) / 60;
    return {
      label,
      size: 4 + i * 2,
      retention: Array.from({ length: n }, (_, w) => (w === 0 ? 1 : Math.min(1, quality * (0.72 * Math.pow(0.86, w - 1) + 0.08)))),
    };
  });
}

const MODES = ['Percent', 'Commits'] as const;
const ICONS = {
  grid: 'M120,56v48a16,16,0,0,1-16,16H56a16,16,0,0,1-16-16V56A16,16,0,0,1,56,40h48A16,16,0,0,1,120,56Zm80-16H152a16,16,0,0,0-16,16v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V56A16,16,0,0,0,200,40Zm-96,96H56a16,16,0,0,0-16,16v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V152A16,16,0,0,0,104,136Zm96,0H152a16,16,0,0,0-16,16v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V152A16,16,0,0,0,200,136Z',
};
const pctText = (r: number) => `${(r * 100).toFixed(r >= 0.995 ? 0 : 1)}%`;

export default function CohortRetention({
  theme = 'light',
  accent = '#2cc4ea',
  title = 'Commit Activity Retention',
  cohorts: cohortsProp,
  columnLabels,
  mode: modeProp = 'users',
  periodLabel = 'W',
  highlight,
  defaultWeeks = 4,
  onModeChange,
  className,
}: CohortRetentionProps) {
  const k = KIT[theme];
  const rawCohorts = useMemo(() => cohortsProp ?? sampleCohorts(), [cohortsProp]);
  const [mode, setMode] = useState(modeProp);
  const [lastProp, setLastProp] = useState(modeProp);
  if (lastProp !== modeProp) {
    setLastProp(modeProp);
    setMode(modeProp);
  }
  const maxAvailablePeriods = rawCohorts.length ? Math.max(...rawCohorts.map((x) => x.retention.length)) : 0;
  const [weekWindow, setWeekWindow] = useState<number>(defaultWeeks);
  const [hover, setHover] = useState<[number, number] | null>(null);

  const visiblePeriods = maxAvailablePeriods > 4 ? Math.min(weekWindow, maxAvailablePeriods) : maxAvailablePeriods;
  const sliceStart = Math.max(0, maxAvailablePeriods - visiblePeriods);

  const cohorts = useMemo(
    () =>
      rawCohorts.map((c) => ({
        ...c,
        retention: c.retention.slice(sliceStart),
        counts: c.counts ? c.counts.slice(sliceStart) : undefined,
      })),
    [rawCohorts, sliceStart]
  );

  const visibleLabels = useMemo(() => {
    if (columnLabels && columnLabels.length >= maxAvailablePeriods) {
      return columnLabels.slice(sliceStart);
    }
    return Array.from({ length: visiblePeriods }, (_, w) => `${periodLabel}${w + 1}`);
  }, [columnLabels, maxAvailablePeriods, sliceStart, visiblePeriods, periodLabel]);

  const periods = visiblePeriods;
  const avg = Array.from({ length: periods }, (_, w) => {
    const vals = cohorts.map((x) => x.retention[w]).filter((v): v is number => v !== undefined);
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
  });
  const totalInCol = Array.from({ length: periods }, (_, w) =>
    cohorts.reduce((sum, x) => sum + (x.counts ? (x.counts[w] ?? 0) : Math.round((x.retention[w] ?? 0) * x.size)), 0)
  );
  const hp = highlight !== undefined ? Math.max(0, Math.min(periods - 1, highlight)) : Math.max(0, periods - 1);
  const choose = (m: (typeof MODES)[number]) => {
    const next = m === 'Percent' ? '%' : 'users';
    setMode(next);
    onModeChange?.(next);
  };

  if (!periods) {
    return (
      <Plate theme={theme} hue={accent} glow={0.08} maxWidth={820} padding="20px 22px 22px" className={className}>
        <Head theme={theme} hue={accent} icon={ICONS.grid} title={title} />
        <div style={{ marginTop: 18, color: k.fg3, fontSize: 13 }}>No commit history yet.</div>
      </Plate>
    );
  }

  const cur = hover ? cohorts[hover[0]] : null;
  const curR = hover && cur ? cur.retention[hover[1]] : undefined;
  const curCount =
    hover && cur
      ? cur.counts
        ? (cur.counts[hover[1]] ?? 0)
        : Math.round((curR ?? 0) * cur.size)
      : undefined;
  const activeColLabel = hover ? visibleLabels[hover[1]] : visibleLabels[hp];
  const hero =
    curR !== undefined
      ? mode === '%'
        ? pctText(curR)
        : `${curCount}`
      : mode === '%'
      ? pctText(avg[hp])
      : `${totalInCol[hp]}`;
  const unit =
    curR !== undefined && cur
      ? mode === '%'
        ? `of peak for ${cur.label} (${activeColLabel})`
        : `commit${curCount === 1 ? '' : 's'} by ${cur.label} (${activeColLabel})`
      : mode === '%'
      ? `avg activity in ${activeColLabel}`
      : `total commit${totalInCol[hp] === 1 ? '' : 's'} in ${activeColLabel}`;
  const line =
    curR !== undefined && cur
      ? `${curCount} commit${curCount === 1 ? '' : 's'} that week · ${cur.size} total across project`
      : `Showing last ${periods} week${periods === 1 ? '' : 's'} across ${cohorts.length} project${cohorts.length === 1 ? '' : 's'} (auto-updates weekly)`;
  const cols = `minmax(88px, 110px) 58px repeat(${periods}, minmax(52px, 1fr))`;

  const fill = (r: number) => mix(accent, Math.round(8 + r * 92), theme === 'dark' ? k.lo : k.hi);
  const textOn = (r: number) => (theme === 'dark' && r < 0.7 ? k.fg : '#06171c');
  const rangeOptions = [4, 8, 12, 20, 24].filter((n) => n <= maxAvailablePeriods);

  return (
    <Plate theme={theme} hue={accent} glow={hover ? 0.3 : 0.18} maxWidth={820} padding="20px 22px 22px" className={className}>
      <style>{`@keyframes ow-cr-in{from{opacity:0;transform:scale(.7)}}`}</style>
      <Head
        theme={theme}
        hue={accent}
        icon={ICONS.grid}
        title={title}
        right={
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {rangeOptions.length > 1 && (
              <div
                role="group"
                aria-label="Weeks range"
                style={{
                  display: 'inline-flex',
                  padding: 3,
                  borderRadius: 999,
                  backgroundColor: k.well,
                  boxShadow: `inset 0 0 0 1px ${k.hair}`,
                }}
              >
                {rangeOptions.map((n) => {
                  const active = weekWindow === n;
                  return (
                    <button
                      key={n}
                      type="button"
                      onClick={() => {
                        setWeekWindow(n);
                        setHover(null);
                      }}
                      style={{
                        border: 0,
                        borderRadius: 999,
                        padding: '3px 8px',
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: 'pointer',
                        backgroundColor: active ? k.sel : 'transparent',
                        color: active ? k.fg : k.fg3,
                        boxShadow: active ? `0 1px 3px rgba(0,0,0,0.12)` : 'none',
                      }}
                    >
                      {n}W
                    </button>
                  );
                })}
              </div>
            )}
            <Segmented theme={theme} options={MODES} value={mode === '%' ? 'Percent' : 'Commits'} onChange={choose} label="Cell values" />
          </div>
        }
      />

      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
        <span style={{ ...NUM, fontSize: 40 }}>{hero}</span>
        <span style={{ fontSize: 14, fontWeight: 500, color: k.fg2 }}>{unit}</span>
      </div>
      <div style={{ fontSize: 12, color: k.fg2, marginTop: 6, fontVariantNumeric: 'tabular-nums' }}>{line}</div>

      <div
        onPointerLeave={() => setHover(null)}
        style={{ marginTop: 16, fontVariantNumeric: 'tabular-nums', overflowX: 'auto', paddingBottom: 4 }}
      >
        <div style={{ minWidth: 168 + periods * 56 }}>
          <div style={{ ...LABEL, display: 'grid', gridTemplateColumns: cols, gap: 4, color: k.fg3, marginBottom: 6 }}>
            <span>Project</span>
            <span>Total</span>
            {visibleLabels.map((lbl, w) => (
              <span key={`${lbl}-${w}`} style={{ textAlign: 'center', fontSize: 10, color: hover?.[1] === w ? k.fg : w === hp && !hover ? k.fg2 : k.fg3, whiteSpace: 'nowrap' }}>
                {lbl}
              </span>
            ))}
          </div>
          {cohorts.map((co, ri) => (
            <div key={`${co.label}-${ri}`} style={{ display: 'grid', gridTemplateColumns: cols, gap: 4, marginBottom: 4, alignItems: 'center' }}>
              <span style={{ fontSize: 12, fontWeight: hover?.[0] === ri ? 600 : 500, color: hover?.[0] === ri ? k.fg : k.fg2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={co.label}>{co.label}</span>
              <span style={{ fontSize: 11.5, color: k.fg3 }}>{co.size.toLocaleString('en-US')}</span>
              {Array.from({ length: periods }, (_, w) => {
                const r = co.retention[w];
                const cnt = co.counts ? (co.counts[w] ?? 0) : Math.round((r ?? 0) * co.size);
                if (r === undefined) {
                  return (
                    <span key={w} aria-hidden="true" style={{ height: 28, display: 'grid', placeItems: 'center' }}>
                      <span style={{ width: 10, height: 2, borderRadius: 2, backgroundColor: k.tick }} />
                    </span>
                  );
                }
                const inCross = hover && (hover[0] === ri || hover[1] === w);
                const isHover = hover && hover[0] === ri && hover[1] === w;
                return (
                  <span
                    key={w}
                    onPointerEnter={() => setHover([ri, w])}
                    style={{
                      height: 28, borderRadius: 6, display: 'grid', placeItems: 'center', cursor: 'crosshair',
                      backgroundColor: fill(r), color: textOn(r), fontWeight: 700, fontSize: 11,
                      opacity: hover && !inCross ? 0.32 : 1,
                      boxShadow: isHover ? `0 0 0 2px ${k.fg}, 0 0 16px ${mix(accent, 60)}` : 'none',
                      transition: 'opacity .15s, box-shadow .15s',
                      animation: `ow-cr-in .45s ${(ri + Math.min(w, 8)) * 0.02}s cubic-bezier(.2,.8,.2,1) both`,
                    }}
                  >
                    {mode === '%' ? (r * 100).toFixed(r >= 0.995 || r === 0 ? 0 : 1) : cnt.toLocaleString('en-US')}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </Plate>
  );
}

type Theme = 'dark' | 'light';
const KIT = {
  dark: {
    hi: '#1a1a1c', lo: '#0e0e0f', fg: '#f3f2ee', fg2: '#a3a29c', fg3: '#6a6964',
    hair: 'rgba(255,255,255,0.07)', tick: 'rgba(255,255,255,0.14)', well: 'rgba(255,255,255,0.05)', sel: 'rgba(255,255,255,0.1)',
    rim: 'inset 0 1px 0 rgba(255,255,255,0.09), inset 0 0 0 1px rgba(255,255,255,0.045)',
    drop: '0 40px 80px -40px rgba(0,0,0,0.9)', grain: 0.06, up: '#2fd67b', down: '#ff6a3d',
  },
  light: {
    hi: '#ffffff', lo: '#f4f3ef', fg: '#0b0b0a', fg2: '#2f2e2a', fg3: '#55534d',
    hair: 'rgba(20,18,10,0.08)', tick: 'rgba(20,18,10,0.14)', well: 'rgba(20,18,10,0.045)', sel: '#ffffff',
    rim: 'inset 0 1px 0 rgba(255,255,255,0.95), inset 0 0 0 1px rgba(20,18,10,0.07)',
    drop: '0 30px 60px -32px rgba(60,40,20,0.35)', grain: 0, up: '#13a35c', down: '#e04a1c',
  },
};
const FONT = {
  display: "var(--ow-font-display, 'Plus Jakarta Sans', system-ui, sans-serif)",
  text: "var(--ow-font-text, 'Plus Jakarta Sans', system-ui, sans-serif)",
};
const mix = (c: string, pct: number, base = 'transparent') => `color-mix(in oklab, ${c} ${pct}%, ${base})`;
const ink = (c: string, theme: Theme) => (theme === 'dark' ? c : mix(c, 72, '#000'));

function Plate({ theme, hue, glow = 0.22, maxWidth, radius = 24, padding = '20px 22px 22px', className, style, children }: {
  theme: Theme; hue: string; glow?: number; maxWidth?: number; radius?: number; padding?: string | number;
  className?: string; style?: CSSProperties; children: ReactNode;
}) {
  const k = KIT[theme];
  return (
    <div className={className ? `ow-plate ${className}` : 'ow-plate'} data-ow-theme={theme} style={{
      position: 'relative', isolation: 'isolate', overflow: 'hidden', boxSizing: 'border-box', width: '100%', maxWidth,
      borderRadius: radius, padding, color: k.fg, fontFamily: FONT.text, fontSize: 14, lineHeight: 1.4,
      backgroundColor: k.lo, backgroundImage: `linear-gradient(180deg, ${k.hi}, ${k.lo})`, boxShadow: `${k.rim}, ${k.drop}`,
      WebkitFontSmoothing: 'antialiased', ...style,
    }}>
      <div aria-hidden style={{ position: 'absolute', inset: 0, zIndex: -1, pointerEvents: 'none', opacity: glow, transition: 'opacity 0.7s cubic-bezier(0.2, 0.7, 0.2, 1)', backgroundImage: `radial-gradient(130% 78% at 50% 120%, ${hue} 0%, ${mix(hue, 34)} 46%, transparent 74%)` }} />
      {children}
    </div>
  );
}

const NUM: CSSProperties = { fontFamily: FONT.display, fontWeight: 600, letterSpacing: '-0.045em', lineHeight: 0.92, fontVariantNumeric: 'tabular-nums' };
const LABEL: CSSProperties = { fontSize: 11, fontWeight: 500, letterSpacing: '0.1em', textTransform: 'uppercase' };

function Icon({ d, size = 20, color = 'currentColor' }: { d: string; size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 256 256" fill={color} aria-hidden="true" style={{ flex: 'none', display: 'block' }}>
      <path d={d} />
    </svg>
  );
}

function Head({ theme, hue, icon, title, right }: { theme: Theme; hue: string; icon: string; title: ReactNode; right?: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', columnGap: 9, rowGap: 10, minHeight: 26 }}>
      <Icon d={icon} color={ink(hue, theme)} />
      <span style={{ fontWeight: 600, fontSize: 15, letterSpacing: '-0.01em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0, maxWidth: 'calc(100% - 30px)' }}>{title}</span>
      {right != null && <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8, color: KIT[theme].fg3, flex: 'none' }}>{right}</div>}
    </div>
  );
}

function Segmented<T extends string>({ theme, options, value, onChange, label }: { theme: Theme; options: readonly T[]; value: T; onChange: (v: T) => void; label: string }) {
  const k = KIT[theme];
  return (
    <div role="radiogroup" aria-label={label} style={{ display: 'inline-flex', padding: 3, gap: 2, borderRadius: 999, backgroundColor: k.well, boxShadow: `inset 0 0 0 1px ${k.hair}` }}>
      {options.map((o) => {
        const on = o === value;
        return (
          <button key={o} type="button" role="radio" aria-checked={on} onClick={() => onChange(o)} style={{
            height: 26, padding: '0 11px', border: 0, borderRadius: 999, cursor: 'pointer', font: 'inherit', fontSize: 12, fontWeight: 600,
            color: on ? k.fg : k.fg3, backgroundColor: on ? k.sel : 'transparent',
            boxShadow: on ? '0 1px 2px rgba(20,18,10,0.1)' : 'none',
            transition: 'color 0.2s, background-color 0.2s',
          }}>{o}</button>
        );
      })}
    </div>
  );
}
