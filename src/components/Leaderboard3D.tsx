'use client';
import { useState, type CSSProperties, type ReactNode } from 'react';

export type LeaderPeriod = 'week' | 'month' | 'all';

export interface Player {
  id: string;
  name: string;
  scores: [number, number, number];
  avatar?: string;
  me?: boolean;
}

export interface Leaderboard3DProps {
  theme?: 'dark' | 'light';
  accent?: string;
  title?: string;
  players?: Player[];
  period?: LeaderPeriod;
  unit?: string;
  onPeriodChange?: (period: LeaderPeriod) => void;
  className?: string;
}

const SAMPLE: Player[] = [
  { id: 'a', name: 'Smart Campus AI', scores: [42, 42, 42] },
  { id: 'b', name: 'Blockchain Creds', scores: [20, 20, 20] },
];
const PERIODS: { id: LeaderPeriod; label: string; long: string }[] = [
  { id: 'week', label: 'Week', long: 'this week' },
  { id: 'month', label: 'Month', long: 'this month' },
  { id: 'all', label: 'All time', long: 'all time' },
];
const LABELS = ['Week', 'Month', 'All time'] as const;
const AVATAR_RAMP = { dark: [100, 80, 62, 48], light: [60, 46, 34, 24] } as const;

const ICONS = {
  trophy: 'M232,64H208V48a8,8,0,0,0-8-8H56a8,8,0,0,0-8,8V64H24A16,16,0,0,0,8,80V96a40,40,0,0,0,40,40h3.65A80.13,80.13,0,0,0,120,191.61V216H96a8,8,0,0,0,0,16h64a8,8,0,0,0,0-16H136V191.58c31.94-3.23,58.44-25.64,68.08-55.58H208a40,40,0,0,0,40-40V80A16,16,0,0,0,232,64ZM48,120A24,24,0,0,1,24,96V80H48v32q0,4,.39,8ZM232,96a24,24,0,0,1-24,24h-.5a81.81,81.81,0,0,0,.5-8.9V80h24Z',
  crown: 'M248,80a28,28,0,1,0-51.12,15.77l-26.79,33L146,73.4a28,28,0,1,0-36.06,0L85.91,128.74l-26.79-33a28,28,0,1,0-26.6,12L47,194.63A16,16,0,0,0,62.78,208H193.22A16,16,0,0,0,209,194.63l14.47-86.85A28,28,0,0,0,248,80ZM128,40a12,12,0,1,1-12,12A12,12,0,0,1,128,40ZM24,80A12,12,0,1,1,36,92,12,12,0,0,1,24,80ZM220,92a12,12,0,1,1,12-12A12,12,0,0,1,220,92Z',
};

export default function Leaderboard3D({
  theme = 'light',
  accent = '#8b5cff',
  title = 'Top FYP Groups',
  players = SAMPLE,
  period = 'all',
  unit = 'pts',
  onPeriodChange,
  className,
}: Leaderboard3DProps) {
  const k = KIT[theme];
  const [p, setP] = useState<LeaderPeriod>(period);
  const [prev, setPrev] = useState(period);
  if (prev !== period) { setPrev(period); setP(period); }
  const pi = Math.max(0, PERIODS.findIndex((x) => x.id === p));
  const ranked = players.map((pl, i) => ({ pl, i })).sort((a, b) => b.pl.scores[pi] - a.pl.scores[pi] || a.i - b.i).map((x) => x.pl);
  const top = ranked.slice(0, 3);
  const podium = [top[1], top[0], top[2]].filter((x): x is Player => !!x);
  const max = Math.max(1, ranked[0]?.scores[pi] ?? 1);
  const meRank = ranked.findIndex((x) => x.me);
  const me = meRank >= 0 ? ranked[meRank] : null;
  const list = ranked.slice(3, 6);
  const pinned = me && meRank >= 6 ? me : null;
  const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
  const first = (n: string) => n.trim().split(/\s+/)[0];
  const setPeriod = (label: (typeof LABELS)[number]) => {
    const next = PERIODS.find((x) => x.label === label)!.id;
    setP(next);
    onPeriodChange?.(next);
  };

  const row = (pl: Player, rank: number) => (
    <div key={pl.id} style={{ display: 'grid', gridTemplateColumns: '22px 30px minmax(0, 1fr) auto auto', alignItems: 'center', columnGap: 10, minHeight: 44, padding: '0 10px', borderRadius: 14, backgroundColor: pl.me ? mix(accent, 10) : 'transparent', boxShadow: pl.me ? `inset 0 0 0 1px ${mix(accent, 26)}` : 'none' }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: pl.me ? ink(accent, theme) : k.fg3, fontVariantNumeric: 'tabular-nums' }}>{rank + 1}</span>
      <Avatar theme={theme} hue={accent} name={pl.name} src={pl.avatar} size={30} tint={rank} />
      <span style={{ fontSize: 13.5, fontWeight: pl.me ? 600 : 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{pl.name}</span>
      <span style={{ width: 84 }}><Track theme={theme} hue={pl.me ? accent : k.fg3} value={pl.scores[pi] / max} height={6} /></span>
      <span style={{ minWidth: 48, textAlign: 'right', fontSize: 13, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{fmt(pl.scores[pi])}</span>
    </div>
  );

  return (
    <Plate theme={theme} hue={accent} glow={me && meRank < 3 ? 0.42 : 0.22} maxWidth={820} className={className}>
      <style>{`@keyframes ow-lb-rise{from{opacity:0;transform:translateY(64px)}}@keyframes ow-lb-bob{50%{transform:translateY(-3px) rotate(-5deg)}}
.ow-lb-col{animation:ow-lb-rise .7s cubic-bezier(.3,1.25,.5,1) both}.ow-lb-crown{animation:ow-lb-bob 2.6s ease-in-out infinite}`}</style>
      <Head theme={theme} hue={accent} icon={ICONS.trophy} title={title} right={<Segmented theme={theme} label="Period" options={LABELS} value={PERIODS[pi].label as (typeof LABELS)[number]} onChange={setPeriod} />} />

      {ranked.length === 0 ? (
        <div style={{ padding: '48px 0 32px', textAlign: 'center', color: k.fg3, fontSize: 13 }}>No scores yet.</div>
      ) : (
        <>
          <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 10, rowGap: 4, marginTop: 14 }}>
            <span style={{ ...NUM, fontSize: 44 }}>{me ? `#${meRank + 1}` : fmt(ranked[0].scores[pi])}</span>
            <span style={{ fontSize: 14, fontWeight: 500, color: k.fg2 }}>
              {`${unit} · ${first(ranked[0].name)} leads ${PERIODS[pi].long}`}
            </span>
          </div>

          <div role="list" style={{ position: 'relative', height: 220, marginTop: 4, overflow: 'hidden' }}>
            <div aria-hidden style={{ position: 'absolute', left: '50%', bottom: -18, width: '86%', height: 70, transform: 'translateX(-50%)', borderRadius: '50%', backgroundImage: `radial-gradient(closest-side, ${mix(accent, 34)}, transparent)` }} />
            <div style={{ position: 'absolute', left: 0, right: 0, bottom: 12, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 10 }}>
              {podium.map((pl) => {
                const rank = top.indexOf(pl);
                const tone = [100, 66, 46][rank];
                const face = mix(accent, tone, '#ffffff');
                return (
                  <div role="listitem" key={`${pl.id}-${p}`} className="ow-lb-col" style={{ display: 'grid', justifyItems: 'center', width: '30%', maxWidth: 120, animationDelay: `${(2 - rank) * 90}ms` }}>
                    <div style={{ position: 'relative', marginBottom: 6 }}>
                      {rank === 0 && <span className="ow-lb-crown" style={{ position: 'absolute', left: '50%', top: -20, marginLeft: -10, display: 'flex', color: ink(accent, theme) }}><Icon d={ICONS.crown} size={20} /></span>}
                      <Avatar theme={theme} hue={accent} name={pl.name} src={pl.avatar} size={rank === 0 ? 46 : 38} tint={rank} ring={`0 0 0 2.5px ${k.hi}, 0 0 0 4.5px ${mix(accent, tone)}`} />
                    </div>
                    <span style={{ fontSize: 12, fontWeight: 600, maxWidth: '100%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: k.fg }}>{first(pl.name)}</span>
                    <span style={{ fontSize: 11, color: k.fg3, fontVariantNumeric: 'tabular-nums', marginBottom: 6 }}>{fmt(pl.scores[pi])}</span>
                    <span aria-hidden style={{ display: 'block', width: '100%', height: 12, borderRadius: '5px 5px 0 0', backgroundColor: mix(face, 70, '#ffffff'), transform: 'perspective(140px) rotateX(56deg)', transformOrigin: '50% 100%' }} />
                    <span aria-hidden style={{ display: 'grid', justifyItems: 'center', alignContent: 'start', width: '100%', height: [84, 60, 44][rank], paddingTop: 8, boxSizing: 'border-box', borderRadius: '0 0 5px 5px', backgroundColor: face, backgroundImage: `linear-gradient(180deg, ${face}, ${mix(accent, tone * 0.35, k.lo)})` }}>
                      <span style={{ ...NUM, fontSize: rank === 0 ? 28 : 22, color: rank === 0 ? '#ffffff' : ink(accent, theme) }}>{rank + 1}</span>
                    </span>
                  </div>
                );
              })}
            </div>
            <div aria-hidden style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 8, backgroundImage: `repeating-linear-gradient(90deg, ${k.tick} 0 2px, transparent 2px 6px)` }} />
          </div>

          {(list.length > 0 || pinned) && (
            <div role="list" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2, marginTop: 12 }}>
              {list.map((pl) => <div role="listitem" key={pl.id}>{row(pl, ranked.indexOf(pl))}</div>)}
              {pinned && <div role="listitem">{row(pinned, meRank)}</div>}
            </div>
          )}
        </>
      )}
    </Plate>
  );
}

function Avatar({ theme, hue, name, src, size, tint = 0, ring }: { theme: Theme; hue: string; name: string; src?: string; size: number; tint?: number; ring?: string }) {
  const initials = name.trim().split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2).toUpperCase();
  return (
    <span aria-hidden style={{ width: size, height: size, flex: 'none', display: 'grid', placeItems: 'center', overflow: 'hidden', borderRadius: 999, fontSize: Math.round(size * 0.36), fontWeight: 700, color: mix(hue, 62, '#000'), backgroundColor: mix(hue, AVATAR_RAMP[theme][tint % 4], '#ffffff'), boxShadow: ring }}>
      {src ? <img src={src} alt="" width={size} height={size} style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover' }} /> : initials}
    </span>
  );
}

type Theme = 'dark' | 'light';
const KIT = {
  dark: { hi: '#1a1a1c', lo: '#0e0e0f', fg: '#f3f2ee', fg2: '#a3a29c', fg3: '#6a6964', hair: 'rgba(255,255,255,0.07)', tick: 'rgba(255,255,255,0.14)', well: 'rgba(255,255,255,0.05)', sel: 'rgba(255,255,255,0.1)', rim: 'inset 0 1px 0 rgba(255,255,255,0.09)', drop: '0 40px 80px -40px rgba(0,0,0,0.9)', grain: 0.06 },
  light: { hi: '#ffffff', lo: '#f4f3ef', fg: '#0b0b0a', fg2: '#2f2e2a', fg3: '#55534d', hair: 'rgba(20,18,10,0.08)', tick: 'rgba(20,18,10,0.14)', well: 'rgba(20,18,10,0.045)', sel: '#ffffff', rim: 'inset 0 1px 0 rgba(255,255,255,0.95), inset 0 0 0 1px rgba(20,18,10,0.07)', drop: '0 30px 60px -32px rgba(60,40,20,0.35)', grain: 0 },
};
const FONT = { display: "var(--ow-font-display, 'Plus Jakarta Sans', system-ui, sans-serif)", text: "var(--ow-font-text, 'Plus Jakarta Sans', system-ui, sans-serif)" };
const mix = (c: string, pct: number, base = 'transparent') => `color-mix(in oklab, ${c} ${pct}%, ${base})`;
const ink = (c: string, theme: Theme) => (theme === 'dark' ? c : mix(c, 72, '#000'));
const NUM: CSSProperties = { fontFamily: FONT.display, fontWeight: 600, letterSpacing: '-0.045em', lineHeight: 0.92, fontVariantNumeric: 'tabular-nums' };

function Plate({ theme, hue, glow = 0.22, maxWidth, radius = 24, padding = '20px 22px 22px', className, style, children }: {
  theme: Theme; hue: string; glow?: number; maxWidth?: number; radius?: number; padding?: string | number; className?: string; style?: CSSProperties; children: ReactNode;
}) {
  const k = KIT[theme];
  return (
    <div className={className ? `ow-plate ${className}` : 'ow-plate'} data-ow-theme={theme} style={{ position: 'relative', isolation: 'isolate', overflow: 'hidden', boxSizing: 'border-box', width: '100%', maxWidth, borderRadius: radius, padding, color: k.fg, fontFamily: FONT.text, fontSize: 14, lineHeight: 1.4, backgroundColor: k.lo, backgroundImage: `linear-gradient(180deg, ${k.hi}, ${k.lo})`, boxShadow: `${k.rim}, ${k.drop}`, WebkitFontSmoothing: 'antialiased', ...style }}>
      <div aria-hidden style={{ position: 'absolute', inset: 0, zIndex: -1, pointerEvents: 'none', opacity: glow, backgroundImage: `radial-gradient(130% 78% at 50% 120%, ${hue} 0%, ${mix(hue, 34)} 46%, transparent 74%)` }} />
      {children}
    </div>
  );
}

function Icon({ d, size = 20, color = 'currentColor' }: { d: string; size?: number; color?: string }) {
  return <svg width={size} height={size} viewBox="0 0 256 256" fill={color} aria-hidden="true" style={{ flex: 'none', display: 'block' }}><path d={d} /></svg>;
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

function Track({ theme, hue, value, height = 10 }: { theme: Theme; hue: string; value: number; height?: number }) {
  const k = KIT[theme];
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  return (
    <div style={{ position: 'relative', height, borderRadius: 99, backgroundImage: `repeating-linear-gradient(90deg, ${k.tick} 0 2px, transparent 2px 6px)` }}>
      <div style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: `${clamp(value) * 100}%`, borderRadius: 99, backgroundImage: `linear-gradient(90deg, ${mix(hue, 55, k.lo)}, ${hue})`, transition: 'width 0.8s cubic-bezier(0.2, 0.8, 0.2, 1)' }} />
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
          <button key={o} type="button" role="radio" aria-checked={on} onClick={() => onChange(o)} style={{ height: 26, padding: '0 11px', border: 0, borderRadius: 999, cursor: 'pointer', font: 'inherit', fontSize: 12, fontWeight: 600, color: on ? k.fg : k.fg3, backgroundColor: on ? k.sel : 'transparent', boxShadow: on ? '0 1px 2px rgba(20,18,10,0.1)' : 'none', transition: 'color 0.2s, background-color 0.2s' }}>{o}</button>
        );
      })}
    </div>
  );
}
