import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type TimeOfDay = 'dawn' | 'noon' | 'dusk' | 'night';
type Choice = TimeOfDay | 'auto';

const TIMES: TimeOfDay[] = ['dawn', 'noon', 'dusk', 'night'];
/* index.html reads this key and repeats timeFor() before first paint. */
const STORAGE_KEY = 'planner.time';

function timeFor(hour: number): TimeOfDay {
  if (hour < 5 || hour >= 20) return 'night';
  if (hour < 11) return 'dawn';
  return hour < 17 ? 'noon' : 'dusk';
}

function storedChoice(): Choice {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) as TimeOfDay | null;
    if (raw && TIMES.includes(raw)) return raw;
  } catch {
    /* storage unavailable */
  }
  return 'auto';
}

interface ThemeValue {
  theme: 'light' | 'dark';
  time: TimeOfDay;
  /** True while the scene follows the clock. */
  auto: boolean;
  setTime: (next: Choice) => void;
  toggle: () => void;
}

const ThemeContext = createContext<ThemeValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState<Choice>(storedChoice);
  const [clock, setClock] = useState<TimeOfDay>(() => timeFor(new Date().getHours()));

  useEffect(() => {
    const id = setInterval(() => setClock(timeFor(new Date().getHours())), 60_000);
    return () => clearInterval(id);
  }, []);

  const time = choice === 'auto' ? clock : choice;
  const theme = time === 'night' ? 'dark' : 'light';

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.time = time;
  }, [theme, time]);

  const setTime = useCallback((next: Choice) => {
    setChoice(next);
    try {
      if (next === 'auto') localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* storage unavailable */
    }
  }, []);

  const toggle = useCallback(() => setTime(theme === 'dark' ? 'noon' : 'night'), [setTime, theme]);

  const value = useMemo(() => ({ theme, time, auto: choice === 'auto', setTime, toggle }) as const, [theme, time, choice, setTime, toggle]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
