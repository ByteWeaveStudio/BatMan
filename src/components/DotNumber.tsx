/* 5x7 dot-matrix figures: one hex byte per row. */
const GLYPHS: Record<string, string> = {
  '0': '0e11131519110e',
  '1': '040c040404040e',
  '2': '0e11010204081f',
  '3': '1f02040201110e',
  '4': '02060a121f0202',
  '5': '1f101e0101110e',
  '6': '0608101e11110e',
  '7': '1f010204080808',
  '8': '0e11110e11110e',
  '9': '0e11110f01020c',
  '%': '18190204081303',
  '₹': '1f041f04180402',
  '/': '01010204081010',
  '-': '0000001f000000',
  ' ': '00000000000000',
};

const DOT = 0.44;

/** Falls back to plain text when a character has no dot-matrix glyph. */
export function DotNumber({ value }: { value: string }) {
  const dots: [number, number][] = [];
  let x = 0;
  for (const ch of value) {
    if (ch === '.' || ch === ',') {
      dots.push([x + 0.5, 6.5]);
      if (ch === ',') dots.push([x + 0.1, 7.4]);
      x += 2;
      continue;
    }
    const glyph = GLYPHS[ch];
    if (!glyph) return <>{value}</>;
    for (let row = 0; row < 7; row++) {
      const bits = Number.parseInt(glyph.slice(row * 2, row * 2 + 2), 16);
      for (let col = 0; col < 5; col++) if ((bits >> (4 - col)) & 1) dots.push([x + col + 0.5, row + 0.5]);
    }
    x += ch === ' ' ? 3 : 6;
  }
  return (
    <svg className="dot-number" viewBox={`-0.5 0 ${x + 0.5} 8`} preserveAspectRatio="xMinYMid meet" role="img" aria-label={value}>
      {dots.map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={DOT} />
      ))}
    </svg>
  );
}
