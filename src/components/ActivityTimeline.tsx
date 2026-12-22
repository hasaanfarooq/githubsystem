'use client';
import { useState, useEffect, useRef, type CSSProperties, type ReactNode } from 'react';

export type ActivityKind = 'commit' | 'comment' | 'join' | 'release' | 'like';

export interface ActivityItem {
  id: string;
  who: string;
  kind: ActivityKind;
  text: string;
  detail?: string;
  ago: string;
  avatar?: string;
  unread?: boolean;
}

export interface ActivityTimelineProps {
  theme?: 'dark' | 'light';
  accent?: string;
  title?: string;
  items?: ActivityItem[];
  live?: boolean;
  max?: number;
  onLike?: (item: ActivityItem, liked: boolean) => void;
  onOpen?: (item: ActivityItem) => void;
  onMarkRead?: (ids: string[]) => void;
  className?: string;
}

const KINDS: { id: ActivityKind; label: string }[] = [
  { id: 'commit', label: 'Code' },
  { id: 'comment', label: 'Comments' },
  { id: 'join', label: 'People' },
  { id: 'release', label: 'Releases' },
  { id: 'like', label: 'Likes' },
];
const SAMPLE: ActivityItem[] = [
  { id: '1', who: 'Ali Khan', kind: 'commit', text: 'pushed commits to main', detail: 'feat: face recognition pipeline', ago: '2h', unread: true },
];
const AVATAR_RAMP = { dark: [100, 80, 62, 48], light: [60, 46, 34, 24] } as const;

const ICONS = {
  pulse: 'M216,40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40Zm-8,96H188.64L159,188a8,8,0,0,1-6.95,4h-.46a8,8,0,0,1-6.89-4.84L103,89.92,79,132a8,8,0,0,1-7,4H48a8,8,0,0,1,0-16H67.36L97.05,68a8,8,0,0,1,14.3.82L153,166.08l24-42.05a8,8,0,0,1,6.95-4h24a8,8,0,0,1,0,16Z',
  commit: 'M256,128a8,8,0,0,1-8,8H183.42a56,56,0,0,1-110.84,0H8a8,8,0,0,1,0-16H72.58a56,56,0,0,1,110.84,0H248A8,8,0,0,1,256,128Z',
  comment: 'M128,24A104,104,0,0,0,36.18,176.88L24.83,210.93a16,16,0,0,0,20.24,20.24l34.05-11.35A104,104,0,1,0,128,24Zm32,128H96a8,8,0,0,1,0-16h64a8,8,0,0,1,0,16Zm0-32H96a8,8,0,0,1,0-16h64a8,8,0,0,1,0,16Z',
  join: 'M256,136a8,8,0,0,1-8,8H232v16a8,8,0,0,1-16,0V144H200a8,8,0,0,1,0-16h16V112a8,8,0,0,1,16,0v16h16A8,8,0,0,1,256,136ZM144,157.68a68,68,0,1,0-71.9,0c-20.65,6.76-39.23,19.39-54.17,37.17A8,8,0,0,0,24,208H192a8,8,0,0,0,6.13-13.15C183.18,177.07,164.6,164.44,144,157.68Z',
  release: 'M101.85,191.14C97.34,201,82.29,224,40,224a8,8,0,0,1-8-8c0-42.29,23-57.34,32.86-61.85a8,8,0,0,1,6.64,14.56c-6.43,2.93-20.62,12.36-23.12,38.91,26.55-2.5,36-16.69,38.91-23.12a8,8,0,1,1,14.56,6.64Zm122-144a16,16,0,0,0-15-15c-12.58-.75-44.73.4-71.4,27.07h0L88,108.7A8,8,0,0,1,76.67,97.39l26.56-26.57A4,4,0,0,0,100.41,64H74.35A15.9,15.9,0,0,0,63,68.68L28.7,103a16,16,0,0,0,9.07,27.16l38.47,5.37,44.21,44.21,5.37,38.49a15.94,15.94,0,0,0,10.78,12.92,16.11,16.11,0,0,0,5.1.83A15.91,15.91,0,0,0,153,227.3L187.32,193A16,16,0,0,0,192,181.65V155.59a4,4,0,0,0-6.83-2.82l-26.57,26.56a8,8,0,0,1-11.71-.42,8.2,8.2,0,0,1,.6-11.1l49.27-49.27h0C223.45,91.86,224.6,59.71,223.85,47.12Z',
  like: 'M240,102c0,70-103.79,126.66-108.21,129a8,8,0,0,1-7.58,0C119.79,228.66,16,172,16,102A62.07,62.07,0,0,1,78,40c20.65,0,38.73,8.88,50,23.89C139.27,48.88,157.35,40,178,40A62.07,62.07,0,0,1,240,102Z',
  caret: 'M216.49,104.49l-80,80a12,12,0,0,1-17,0l-80-80a12,12,0,0,1,17-17L128,159l71.51-71.52a12,12,0,0,1,17,17Z',
  checks: 'M152.41,88.56l-89.6,88a12,12,0,0,1-16.82,0L7.59,138.85a12,12,0,0,1,16.82-17.13l30,29.46,81.19-79.74a12,12,0,0,1,16.82,17.12Zm96.15-17a12,12,0,0,0-17-.15L150.4,151.18l-7.88-7.74a12,12,0,0,0-16.82,17.12l16.29,16a12,12,0,0,0,16.82,0l89.6-88A12,12,0,0,0,248.56,71.59Z',
};

export default function ActivityTimeline({
  theme = 'light',
  accent = '#2cc4ea',
  title = 'Recent Commits & Activity',
  items: itemsProp,
  live = false,
  max = 5,
  onLike,
  onOpen,
  onMarkRead,
  className,
}: ActivityTimelineProps) {
  const k = KIT[theme];
  const items = itemsProp ?? SAMPLE;
  const [list, setList] = useState(items);
  const [unread, setUnread] = useState<string[]>(() => items.filter((i) => i.unread).map((i) => i.id));
  const [prev, setPrev] = useState(() => JSON.stringify(items));
  if (prev !== JSON.stringify(items)) {
    setPrev(JSON.stringify(items));
    setList(items);
    setUnread(items.filter((i) => i.unread).map((i) => i.id));
  }
  const [filter, setFilter] = useState<ActivityKind | 'all'>('all');
  const [open, setOpen] = useState<string | null>(null);
  const [liked, setLiked] = useState<string[]>([]);

  const shown = list.filter((i) => filter === 'all' || i.kind === filter).slice(0, Math.max(1, max));
  const count = unread.filter((id) => list.some((i) => i.id === id)).length;
  const openItem = (it: ActivityItem) => {
    if (it.detail) setOpen((o) => (o === it.id ? null : it.id));
    setUnread((u) => u.filter((x) => x !== it.id));
    onOpen?.(it);
  };
  const markAll = () => {
    const ids = unread.filter((id) => list.some((i) => i.id === id));
    setUnread([]);
    onMarkRead?.(ids);
  };

  return (
    <Plate theme={theme} hue={accent} glow={count ? 0.26 : 0.12} maxWidth={820} className={className}>
      <Head
        theme={theme}
        hue={accent}
        icon={ICONS.pulse}
        title={title}
        right={
          <button type="button" disabled={!count} onClick={markAll} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 28, padding: '0 11px', border: 0, borderRadius: 999, font: 'inherit', fontSize: 12, fontWeight: 600, color: count ? k.fg : k.fg3, backgroundColor: count ? k.well : 'transparent', boxShadow: count ? `inset 0 0 0 1px ${k.hair}` : 'none', cursor: count ? 'pointer' : 'default' }}>
            <Icon d={ICONS.checks} size={13} />{count ? 'Mark read' : 'All read'}
          </button>
        }
      />

      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 12 }}>
        <span style={{ ...NUM, fontSize: 40, color: count ? k.fg : k.fg3, transition: 'color .3s' }}>{count}</span>
        <span style={{ fontSize: 13, fontWeight: 500, color: k.fg2 }}>{count === 1 ? 'new commit' : count ? 'new commits' : 'all caught up'}</span>
      </div>

      <div style={{ position: 'relative', marginTop: 12 }}>
        <span aria-hidden style={{ position: 'absolute', left: 17, top: 14, bottom: 14, width: 2, backgroundImage: `repeating-linear-gradient(180deg, ${k.tick} 0 2px, transparent 2px 6px)` }} />
        {shown.length === 0 && <div style={{ padding: '18px 0 18px 50px', fontSize: 13, color: k.fg3 }}>No commits recorded yet.</div>}
        <div role="list" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)' }}>
          {shown.map((it, idx) => {
            const isOpen = open === it.id && !!it.detail;
            const isUnread = unread.includes(it.id);
            const isLiked = liked.includes(it.id);
            return (
              <div role="listitem" key={it.id} style={{ position: 'relative', display: 'flex', gap: 12, padding: '4px 0' }}>
                <span style={{ position: 'relative', zIndex: 1, display: 'grid', placeItems: 'center', width: 34, height: 34, marginTop: 4, flex: 'none', borderRadius: 999, color: ink(accent, theme), backgroundColor: mix(accent, 12, '#ffffff'), boxShadow: `0 0 0 4px #fafaf8, inset 0 0 0 1px ${mix(accent, 26)}` }}>
                  <Icon d={ICONS[it.kind]} size={15} />
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 2 }}>
                    <button
                      type="button"
                      aria-expanded={it.detail ? isOpen : undefined}
                      onClick={() => openItem(it)}
                      style={{ display: 'flex', alignItems: 'flex-start', gap: 9, flex: 1, minWidth: 0, padding: '6px 10px', border: 0, borderRadius: 14, textAlign: 'left', font: 'inherit', color: k.fg, backgroundColor: isOpen ? k.well : 'transparent', transition: 'background-color .2s' }}
                    >
                      <span style={{ display: 'flex', flex: 'none' }}><Avatar theme={theme} hue={accent} name={it.who} src={it.avatar} size={22} tint={idx + 1} /></span>
                      <span style={{ flex: 1, minWidth: 0, fontSize: 13, lineHeight: 1.4 }}>
                        <b style={{ fontWeight: 600 }}>{it.who}</b> <span style={{ color: k.fg2 }}>{it.text}</span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 1, fontSize: 11, color: isUnread ? ink(accent, theme) : k.fg3, fontVariantNumeric: 'tabular-nums' }}>
                          {isUnread && <span style={{ width: 6, height: 6, flex: 'none', borderRadius: 9, backgroundColor: accent }} />}
                          {it.ago}{isUnread ? ' · new' : ''}
                        </span>
                      </span>
                      {it.detail && <span aria-hidden style={{ display: 'flex', marginTop: 4, flex: 'none', color: k.fg3, transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform .25s' }}><Icon d={ICONS.caret} size={11} /></span>}
                    </button>
                    <button
                      type="button"
                      onClick={() => { setLiked((s) => (s.includes(it.id) ? s.filter((x) => x !== it.id) : [...s, it.id])); onLike?.(it, !isLiked); }}
                      style={{ display: 'grid', placeItems: 'center', width: 32, height: 32, flex: 'none', padding: 0, border: 0, borderRadius: 999, color: isLiked ? ink(accent, theme) : k.fg3, backgroundColor: isLiked ? mix(accent, 12) : 'transparent', opacity: isLiked ? 1 : 0.75 }}
                    >
                      <Icon d={ICONS.like} size={13} />
                    </button>
                  </div>
                  {isOpen && it.detail && (
                    <div style={{ margin: '4px 36px 6px 41px', padding: '8px 12px', borderRadius: 12, fontSize: 12, lineHeight: 1.5, color: k.fg2, backgroundColor: k.well, boxShadow: `inset 2px 0 0 ${ink(accent, theme)}` }}>{it.detail}</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Plate>
  );
}

function Avatar({ theme, hue, name, src, size, tint = 0 }: { theme: Theme; hue: string; name: string; src?: string; size: number; tint?: number }) {
  const initials = name.trim().split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, size < 26 ? 1 : 2).toUpperCase();
  return (
    <span aria-hidden style={{ width: size, height: size, flex: 'none', display: 'grid', placeItems: 'center', overflow: 'hidden', borderRadius: 999, fontSize: Math.round(size * 0.42), fontWeight: 700, color: mix(hue, theme === 'dark' ? 18 : 62, '#000'), backgroundColor: mix(hue, AVATAR_RAMP[theme][tint % 4], '#ffffff') }}>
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
