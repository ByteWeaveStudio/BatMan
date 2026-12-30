import type { useGrowthTree } from '../../hooks/useGrowthTree';
import { pillarProgress, pillarShortName, pillarVar } from '../../lib/tree';
import { PILLARS } from '../../lib/types';

const MAX_LEAVES = 48;

/** One tree per pillar: a leaf per task, filled once it's done. */
export function PillarTrees({ areasOf }: { areasOf: ReturnType<typeof useGrowthTree>['areasOf'] }) {
  return (
    <div className="pillar-trees">
      {PILLARS.map((pillar) => {
        const tasks = areasOf(pillar).flatMap((a) => a.children.flatMap((t) => t.children));
        const done = tasks.filter((t) => t.completed).length;
        const pct = pillarProgress(areasOf(pillar));
        const height = 46 + pct * 0.5;
        const top = 128 - height;
        const shown = Math.min(tasks.length, MAX_LEAVES);
        const filled = tasks.length ? Math.round((done / tasks.length) * shown) : 0;
        return (
          <figure key={pillar} className="card pillar-tree" style={{ ['--leaf' as string]: pillarVar(pillar) }}>
            <svg viewBox="0 0 160 160" aria-hidden="true">
              <ellipse cx="80" cy="152" rx="46" ry="6" fill="var(--track)" />
              <path d={`M75 152Q79 ${150 - height / 2} 78 ${top}H83Q83 ${150 - height / 2} 87 152Z`} fill="#9a6b50" />
              {Array.from({ length: shown }, (_, i) => {
                const r = Math.min(9.6, 58 / Math.sqrt(shown)) * Math.sqrt(i + 0.3);
                return (
                  <circle
                    key={i}
                    className={i < filled ? 'is-done' : undefined}
                    cx={80 + r * Math.cos(i * 2.4)}
                    cy={top + r * Math.sin(i * 2.4) * 0.85}
                    r="8"
                  />
                );
              })}
            </svg>
            <figcaption>
              <strong>{pillarShortName(pillar)}</strong>
              <span>{tasks.length ? `${done} of ${tasks.length} tasks` : 'No tasks yet'}</span>
            </figcaption>
          </figure>
        );
      })}
    </div>
  );
}
