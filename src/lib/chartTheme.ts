/*
 * Chart colour system.
 *
 * The sequential ramps were checked with the data-viz validator against both
 * surfaces (#ffffff light, #1b2562 night): single hue, monotone lightness,
 * >=0.06 step gaps, and the first non-zero step clears 2:1.
 * Changing a value here means re-running that validator.
 */

export interface ChartTheme {
  mode: 'light' | 'dark';
  text: string;
  muted: string;
  subtle: string;
  grid: string;
  surface: string;
  border: string;
  series: [string];
  seriesWash: string;
  reference: string;
  /** Sequential bins, near-zero → high. */
  ramp: [string, string, string, string, string];
  noData: string;
}

const LIGHT: ChartTheme = {
  mode: 'light',
  text: '#1d2350',
  muted: '#474d78',
  subtle: '#5f658c',
  grid: '#e8eaf4',
  surface: '#ffffff',
  border: '#dfe1ee',
  series: ['#2c8a5a'],
  seriesWash: 'rgba(44, 138, 90, 0.14)',
  reference: '#5f658c',
  ramp: ['#e3f0e8', '#7fc49b', '#58a97b', '#358657', '#1b5c3d'],
  noData: '#f0f1f8',
};

const DARK: ChartTheme = {
  mode: 'dark',
  text: '#f3f4ff',
  muted: '#c5cbf4',
  subtle: '#a9b1e4',
  grid: '#2a3577',
  surface: '#1b2562',
  border: '#35408a',
  series: ['#5bbb85'],
  seriesWash: 'rgba(91, 187, 133, 0.18)',
  reference: '#a9b1e4',
  ramp: ['#243470', '#2f6b63', '#3c9270', '#5bbb85', '#9be8b0'],
  noData: '#161f54',
};

export function chartTheme(mode: 'light' | 'dark'): ChartTheme {
  return mode === 'dark' ? DARK : LIGHT;
}

/** Five bins keeps the legend readable; past ~7 classes adjacent bins blur. */
export const RAMP_BINS = [
  { max: 0, label: '0%' },
  { max: 25, label: '1–25%' },
  { max: 50, label: '26–50%' },
  { max: 75, label: '51–75%' },
  { max: 100, label: '76–100%' },
] as const;

export function rampColor(theme: ChartTheme, pct: number): string {
  if (pct <= 0) return theme.ramp[0];
  if (pct <= 25) return theme.ramp[1];
  if (pct <= 50) return theme.ramp[2];
  if (pct <= 75) return theme.ramp[3];
  return theme.ramp[4];
}
