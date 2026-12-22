/**
 * The hair quiz's own icons, all drawn from one idea: a strand of hair.
 * Lines use the text colour (wine), highlights the brand pink; locks of
 * coloured hair use the real hair colour.
 */
import { useId, type ReactNode } from 'react';

const PINK = '#e99aa9';
const BROWN = '#5b3a31';

/** A springy curl: `turns` loops of radius `r` running down the icon. */
function coil(cx: number, r: number, turns: number, top = 8, bottom = 40): string {
  const steps = turns * 20;
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const angle = (i / 20) * Math.PI * 2;
    const x = cx + r * Math.sin(angle);
    const y = top + r * 0.55 + ((bottom - top - r * 1.1) * i) / steps - r * 0.55 * Math.cos(angle);
    return `${x.toFixed(1)} ${y.toFixed(1)}`;
  });
  return `M${points.join('L')}`;
}

const wave = (x: number, top = 7) => `M${x} ${top}c6 6-6 11 0 17s-6 11 0 17`;
const SCALP = 'M6 38q18-11 36 0';

/** A hair swatch like on a salon colour card: rounded top, tapered tip, dyed towards the ends. */
function Swatch({ root, ends }: { root: string; ends: string }) {
  const id = useId();
  return <>
    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset=".22" stopColor={root} /><stop offset=".6" stopColor={ends} /></linearGradient>
    <path d="M15 9q0-4 4-4h11q4 0 4 4c0 13 5 23-6 34 1-9-13-16-13-34z" fill={`url(#${id})`} stroke="none" />
    <path d="M20.5 10c0 10 5 15 8 22M25 10c0 9 4 13 5.5 19M29.5 10c0 7 2 10 2.5 15" stroke="#fff" strokeOpacity=".45" strokeWidth="1.5" />
  </>;
}

/** A ponytail: the more strands, the thicker the hair. */
const ponytail = (strands: string) => <><path d={strands} /><path d="M19 13h10" stroke={PINK} strokeWidth="7" /></>;
/** Short rays: shine. */
const shine = (x: number, y: number) => <path d={`M${x} ${y - 7}v3M${x} ${y + 4}v3M${x - 7} ${y}h3M${x + 4} ${y}h3`} stroke={PINK} />;
const drop = (x: number, y: number) => <path d={`M${x} ${y}c4 5 6 7.5 6 10.5a6 6 0 0 1-12 0c0-3 2-5.5 6-10.5z`} fill={PINK} stroke="none" />;
const tick = <><circle cx="36" cy="14" r="8" fill={PINK} stroke="none" /><path d="M32.5 14l2.5 2.5 4.5-5" strokeWidth="2.2" /></>;

const ICONS: Record<string, ReactNode> = {
  // Pattern
  straight: <path d="M14 7v34M24 7v34M34 7v34" />,
  wavy: <path d={`${wave(14)}${wave(24)}${wave(34)}`} />,
  curly: <path d={`${coil(15, 6, 3)}${coil(33, 6, 3)}`} />,
  coily: <path d={`${coil(12, 4, 7)}${coil(24, 4, 7)}${coil(36, 4, 7)}`} strokeWidth="1.8" />,
  // Thickness
  fine: ponytail('M23 13C20 24 23 32 21 41M25 13C27 24 25 32 26 42'),
  normal: ponytail('M21 13C13 24 16 32 13 40M23 13C20 24 22 32 20 42M25 13C28 24 26 32 28 42M27 13C35 24 32 32 35 40'),
  thick: ponytail('M20 13C6 22 10 32 7 38M21.5 13C12 24 15 32 13 41M23 13C18 24 21 32 19 42M24.5 13C24 24 27 32 25 43M26 13C31 24 30 32 31 42M27 13C37 24 34 32 36 41M28 13C43 22 39 32 41 38'),
  // Colour
  natural: <><path d={wave(17)} /><path d="M23 29c0-10 6-15 17-15 0 11-6 16-17 15z" fill={PINK} stroke="none" /><path d="M23 29l9-8" /></>,
  coloured: <Swatch root={BROWN} ends="#c2456b" />,
  bleached: <Swatch root={BROWN} ends="#efd9a7" />,
  yellowTones: <Swatch root="#e6d8b8" ends="#efc62f" />,
  orangeTones: <Swatch root={BROWN} ends="#e5832f" />,
  redTones: <Swatch root={BROWN} ends="#b3262e" />,
  refreshColour: <><g transform="translate(-6 0)"><Swatch root="#c2456b" ends="#c2456b" /></g>{drop(38, 16)}</>,
  // Lengths
  dryness: <path d="M14 7l3 6-6 6 6 6-6 6 5 10M25 7l3 6-6 6 6 6-6 6 5 10M36 7l3 6-6 6 6 6-6 6 5 10" strokeWidth="2" />,
  frizz: <><path d={wave(24)} /><path d="M25 12q6-1 9-6M22 18q-7 0-10-6M25 25q8 0 11-6M21 31q-7 1-10-5M25 37q7 1 11-5" stroke={PINK} strokeWidth="2" /></>,
  breakage: <><path d="M16 7v13M16 26v15" /><path d="M12 22.5l8 1" stroke={PINK} /><path d="M33 7v18M33 25q0 9-6 16M33 25q0 9 6 16M33 25v13" /></>,
  dull: <><path d={wave(12)} /><path d={`${wave(21)}${wave(30)}`} opacity=".3" />{shine(39, 13)}</>,
  lengthsFine: <><path d={`${wave(13)}${wave(23)}`} />{tick}</>,
  // Scalp
  oily: <><path d={SCALP} /><path d="M13 33q-1-9-5-14M35 33q1-9 5-14" />{drop(24, 9)}</>,
  dandruff: <><path d={SCALP} /><path d="M13 33q-1-11-5-17M24 31V13M35 33q1-11 5-17" /><g fill={PINK} stroke="none"><circle cx="17" cy="17" r="2.5" /><circle cx="31" cy="21" r="2.5" /><circle cx="18" cy="26" r="1.8" /><circle cx="30" cy="11" r="1.8" /></g></>,
  hairLoss: <><path d={SCALP} /><path d="M13 33q-1-11-5-17M35 33q1-11 5-17" /><path d="M21 23q6-6 3-15" stroke={PINK} strokeDasharray="4 5" /></>,
  scalpFine: <><path d={SCALP} /><path d="M11 34q-1-9-4-14M20 32q0-9-2-15M29 32q0-4 1-7" />{tick}</>,
  // Styling
  heat: <><path d={`${wave(12)}${wave(21)}`} /><path d="M36 14c1 6 6 8 6 15a7 7 0 0 1-14 0c0-3 1.5-5 3-6.5.5 2 1.5 3 2.5 3 1-4 0-7 2.5-11.5z" fill={PINK} stroke="none" /></>,
  volume: <><path d={SCALP} /><path d="M11 34Q9 20 3 15M19 32q0-13-5-20M29 32q0-13 5-20M37 34q2-14 8-19" /><path d="M24 26V8M19 13l5-5 5 5" stroke={PINK} /></>,
  curls: <><path d={coil(18, 8, 3)} />{shine(37, 18)}</>,
  hold: <><path d="M12 7q2 11 9 16M24 7v34M36 7q-2 11-9 16M21 25q-6 6-7 16M27 25q6 6 7 16" /><path d="M18 24h12" stroke={PINK} strokeWidth="7" /></>,
  texture: <><path d="M9 34C8 22 11 15 18 10c-2 7 0 11 3 14 0-9 3-14 10-18-2 9 0 13 3 17 1-4 3-6 6-8-3 7-1 12-1 19" /><path d="M7 41q17-7 34 0" stroke={PINK} /></>,
  noStyling: <><path d={wave(24)} /><path d="M7 19h8M5 26h7M33 19h8M36 26h7" stroke={PINK} strokeWidth="2" /></>,
  // Routine steps
  shampoo: <><path d="M14 20h20v18a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4zM24 20v-9M17 11h9q5 0 5 4" /><path d="M20 26c3 2.5-3 4.5 0 7s0 3 0 4M28 26c3 2.5-3 4.5 0 7s0 3 0 4" stroke={PINK} /></>,
  condition: <><path d="M8 18h32v-6H8zM11 18h26v18a5 5 0 0 1-5 5H16a5 5 0 0 1-5-5z" /><path d="M16 29q4-5 8 0t8 0" stroke={PINK} strokeWidth="3" /></>,
  leave_in: <><path d="M12 24h16v14a4 4 0 0 1-4 4h-8a4 4 0 0 1-4-4zM16 24v-6h8v6M14 18v-7h14l-2 7M26 12" /><g fill={PINK} stroke="none"><circle cx="34" cy="13" r="2" /><circle cx="40" cy="9" r="2" /><circle cx="40" cy="17" r="2" /></g></>,
  scalp: <><path d={SCALP} /><path d="M11 34q-1-8-4-12M37 34q1-8 4-12" />{drop(24, 13)}<path d="M20 6h8" /></>,
  style: <><path d="M8 12h32v7H8zM11 19v13M17 19v13M23 19v13M29 19v13M37 19v13" /><path d="M9 39q7.5-5 15 0t15 0" stroke={PINK} /></>,
  // Budget
  budgetAny: <><path d="M8 10h15l17 17-14 14L8 24z" /><circle cx="16" cy="18" r="3" fill={PINK} stroke="none" /><path d="M23 30l7-7" stroke={PINK} /></>,
  budgetLow: <><ellipse cx="24" cy="29" rx="14" ry="6" /><path d="M10 29v5c0 3.3 6.3 6 14 6s14-2.7 14-6v-5" /></>,
  budgetMid: <><ellipse cx="24" cy="14" rx="14" ry="6" fill={PINK} /><path d="M10 14v20c0 3.3 6.3 6 14 6s14-2.7 14-6V14M10 21c0 3.3 6.3 6 14 6s14-2.7 14-6M10 28c0 3.3 6.3 6 14 6s14-2.7 14-6" /></>,
};

export default function QuizIcon({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}
