import { useId } from 'react';
import { clamp } from '../lib/format';

const COINS = Array.from({ length: 60 }, (_, i) => ({ row: Math.floor(i / 6), col: i % 6 }));

/** Fills with the share of this year's income that was saved. */
export function SavingsJar({ savings, income }: { savings: number; income: number }) {
  const clip = useId();
  const share = income > 0 ? clamp(savings / income, 0, 1) : 0;
  const level = 174 - share * 136;
  return (
    <figure className="card jar">
      <svg viewBox="0 0 150 184" aria-hidden="true">
        <defs>
          <clipPath id={clip}>
            <rect x="17" y="30" width="116" height="144" rx="26" />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clip})`}>
          <rect x="17" y="30" width="116" height="144" fill="#fff" opacity=".35" />
          {share > 0 ? (
            <>
              <rect x="17" y={level} width="116" height="150" fill="#f3c04e" />
              {COINS.map(({ row, col }) => (
                <ellipse key={`${row}-${col}`} cx={26 + col * 20 + (row % 2) * 8} cy={level + 6 + row * 15} rx="10" ry="6" fill="#ffdf85" stroke="#d99a2b" strokeWidth="1.5" />
              ))}
            </>
          ) : null}
        </g>
        <rect x="17" y="30" width="116" height="144" rx="26" fill="none" stroke="currentColor" strokeOpacity=".45" strokeWidth="3" />
        <rect x="28" y="12" width="94" height="18" rx="7" fill="#ee7d6b" />
        <path d="M32 62v66" stroke="#fff" strokeWidth="6" strokeLinecap="round" opacity=".6" />
      </svg>
      <figcaption>{income > 0 ? `${Math.round(share * 100)}% of income saved` : 'Add income to start filling the jar'}</figcaption>
    </figure>
  );
}
