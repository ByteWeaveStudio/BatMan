import { useId, type ReactNode } from 'react';
import type { TimeOfDay } from '../context/ThemeContext';

type Season = 'winter' | 'spring' | 'summer' | 'monsoon' | 'autumn';

/* far hills, mid hills, near hills, tree, tree highlight */
const SEASONS: Record<Season, [string, string, string, string, string]> = {
  winter: ['#a5b0d8', '#bccae2', '#e3ebf4', '#5d8c88', '#4a7674'],
  spring: ['#b0a8d8', '#a8cc9c', '#8cc182', '#f2a3be', '#e88aac'],
  summer: ['#c8a8bc', '#dfc67c', '#cbb65c', '#7ba45c', '#5f8c4a'],
  monsoon: ['#8ea8d2', '#72b48e', '#52a070', '#2f8060', '#3f9468'],
  autumn: ['#b2a0ce', '#d8a864', '#c08e4c', '#dc6c40', '#eb9a44'],
};

const SKY: Record<TimeOfDay, [string, string, string]> = {
  dawn: ['#bcc6ee', '#f5d2d8', '#fde8c4'],
  noon: ['#97caf2', '#c6e3f7', '#f0f7ee'],
  dusk: ['#aba8e0', '#f0b3ba', '#fcd3a0'],
  night: ['#0d1544', '#26327a', '#535ca6'],
};

const SUN_Y = { dawn: 196, noon: 84, dusk: 214, night: 0 };

function seasonOf(month: number): Season {
  if (month === 12 || month < 3) return 'winter';
  if (month < 5) return 'spring';
  if (month === 5) return 'summer';
  return month < 10 ? 'monsoon' : 'autumn';
}

/** Pulls a daylight colour towards the light of the hour. */
function tint(color: string, time: TimeOfDay): string {
  if (time === 'night') return `color-mix(in srgb, ${color} 34%, #1a2566)`;
  if (time === 'dusk') return `color-mix(in srgb, ${color} 76%, #a45c86)`;
  if (time === 'dawn') return `color-mix(in srgb, ${color} 84%, #f2c4c8)`;
  return color;
}

type Ridge = (x: number) => number;
const ridge = (base: number, amp: number, phase: number): Ridge => (x) =>
  base - amp * Math.sin(x / 170 + phase) - amp * 0.5 * Math.sin(x / 71 + phase * 2);

const FAR = ridge(238, 38, 1);
const MID = ridge(288, 20, 3.2);
const NEAR = ridge(346, 11, 0.4);
const FRONT = ridge(396, 9, 2);

function hillPath(f: Ridge): string {
  let d = 'M0 420';
  for (let x = 0; x <= 1200; x += 20) d += `L${x} ${f(x).toFixed(1)}`;
  return `${d}L1200 420Z`;
}

const PATHS = { far: hillPath(FAR), mid: hillPath(MID), near: hillPath(NEAR), front: hillPath(FRONT) };
const STARS = Array.from({ length: 44 }, (_, i) => ({ x: (i * 277) % 1200, y: (i * 83) % 200, r: i % 4 ? 1.3 : 2.2, o: 0.45 + (i % 5) / 10 }));
const SNOW = Array.from({ length: 36 }, (_, i) => ({ x: (i * 331) % 1200, y: (i * 97) % 330, r: 2 + (i % 3) }));
const LANTERNS = [[430, 150], [520, 90], [770, 140], [850, 190], [960, 110], [340, 95]];

/** Decorative backdrop. The balloon climbs with `progress` (0–100). */
export function Scene({ month, time, progress }: { month: number; time: TimeOfDay; progress: number }) {
  const skyId = useId();
  const season = seasonOf(month);
  const [far, mid, near, leaf, leafAlt] = SEASONS[season];
  const sky = SKY[time];
  const night = time === 'night';
  const lit = night || time === 'dusk';
  const paint = (c: string) => ({ fill: tint(c, time) });

  const tree = (x: number, scale: number, f: Ridge) => {
    const color = paint((x * 7) % 2 ? leaf : leafAlt);
    return (
      <g key={x} transform={`translate(${x} ${(f(x) + 3).toFixed(1)}) scale(${scale})`}>
        <rect x="-2" y="-14" width="4" height="14" style={paint('#7a5a4c')} />
        {season === 'winter' ? (
          <>
            <path d="M0-52 15-26H8L19-9H-19L-8-26H-15Z" style={color} />
            <path d="M0-52 8-38H-8Z" style={paint('#f4f8fc')} />
          </>
        ) : (
          <>
            <circle cy="-28" r="17" style={color} />
            <circle cx="-10" cy="-20" r="11" style={color} />
            <circle cx="11" cy="-20" r="12" style={color} />
          </>
        )}
      </g>
    );
  };

  const house = (x: number, roof: string) => (
    <g key={x} transform={`translate(${x} ${(MID(x) + 2).toFixed(1)})`}>
      <rect x="-13" y="-20" width="26" height="20" style={paint('#f5e6d8')} />
      <path d="M-18-19 0-36 18-19Z" style={paint(roof)} />
      <rect x="-7" y="-14" width="6" height="7" fill={lit ? '#ffd672' : '#8aa4c4'} />
      <rect x="3" y="-12" width="6" height="12" style={paint('#a0705a')} />
    </g>
  );

  const cloud = (x: number, y: number, scale: number, opacity: number): ReactNode => (
    <g key={x} transform={`translate(${x} ${y}) scale(${scale})`} fill="#fff" opacity={night ? opacity * 0.25 : opacity}>
      <ellipse rx="52" ry="14" />
      <circle cx="-16" cy="-10" r="17" />
      <circle cx="11" cy="-15" r="22" />
    </g>
  );

  return (
    <div className="scene" aria-hidden="true">
      <svg viewBox="0 0 1200 420" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id={skyId} x2="0" y2="1">
            <stop stopColor={sky[0]} />
            <stop offset=".45" stopColor={sky[1]} />
            <stop offset=".8" stopColor={sky[2]} />
          </linearGradient>
        </defs>
        <rect width="1200" height="420" fill={`url(#${skyId})`} />

        {night ? (
          <>
            {STARS.map((s, i) => (
              <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" opacity={s.o} />
            ))}
            <circle cx="830" cy="112" r="30" fill="#f8efcf" />
            <circle cx="842" cy="104" r="26" fill={sky[0]} />
          </>
        ) : (
          <g transform={`translate(${time === 'dusk' ? 480 : 830} ${SUN_Y[time]})`}>
            <circle r="80" fill="#fff6d8" opacity=".35" />
            <circle r="40" fill={time === 'dusk' ? '#ff9d72' : '#ffe08a'} />
          </g>
        )}

        <g className="scene__clouds">{[cloud(300, 120, 1.1, 0.75), cloud(960, 150, 0.9, 0.7), cloud(560, 62, 0.7, 0.55)]}</g>

        <path d={PATHS.far} style={paint(far)} opacity=".75" />
        <path d={PATHS.mid} style={paint(mid)} />
        {[house(790, '#c9604f'), house(826, '#5f7fb8'), house(868, '#d08a4a')]}
        {[410, 440, 735, 905, 940, 1010].map((x) => tree(x, 0.62, MID))}
        <path d="M0 332Q300 316 620 326T1200 320V372H0Z" style={paint('#a9d3ea')} />
        <path d="M380 340h70M520 348h46M720 338h90M900 350h60" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" opacity=".5" />

        {progress >= 100
          ? LANTERNS.map(([x, y]) => (
              <g key={x} transform={`translate(${x} ${y})`}>
                <circle r="24" fill="#ffd672" opacity=".3" />
                <path d="M-9-12H9L7 10H-7Z" fill="#ffb95c" />
                <rect x="-7" y="10" width="14" height="3" fill="#c9702e" />
              </g>
            ))
          : null}

        <path d={PATHS.near} style={paint(near)} />
        {[250, 350, 392, 505, 770, 850, 1040, 1100].map((x, i) => tree(x, 0.95 + (i % 3) * 0.14, NEAR))}
        <path d={PATHS.front} style={paint(leafAlt)} />
        {season === 'winter' ? SNOW.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" opacity=".8" />) : null}

        <g transform="translate(660 0)">
          <g className="scene__balloon" style={{ transform: `translateY(${292 - Math.min(100, progress) * 2.1}px)` }}>
            {night ? <circle cy="-16" r="74" fill="#ffd672" opacity=".2" /> : null}
            <path d="M0-62C36-62 46-34 41-13 35 11 15 24 10 34H-10C-15 24-35 11-41-13-46-34-36-62 0-62Z" fill="#ee7d6b" />
            <path d="M0-62C15-62 20-34 18-13 15 11 6 24 4 34H-4C-6 24-15 11-18-13-20-34-15-62 0-62Z" fill="#ffd98a" />
            <path d="M-41-13Q0 6 41-13L39-3Q0 16-39-3Z" fill="#4d6fc0" />
            <path d="M-9 34-7 44M9 34 7 44" stroke="#5c4a52" strokeWidth="1.5" />
            <rect x="-9" y="43" width="18" height="13" rx="3" fill="#a8683f" />
          </g>
        </g>
      </svg>
    </div>
  );
}
