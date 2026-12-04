import { GanttGroup } from './timeline.model';

function hslToHex(h: number, s: number, l: number): string {
  s /= 100;
  l /= 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x];
  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hashOf(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0;
  }
  return hash & 0x7fffffff;
}

/** Share of white mixed into a bar's colour for its light shade. */
export const LIGHT_SHADE_MIX = 0.6;

/** `hex` mixed with white by `share` (0 keeps it, 1 is white): a solid colour, so
    nothing drawn behind the bar shows through. */
export function lightShade(hex: string, share = LIGHT_SHADE_MIX): string {
  const channel = (offset: number) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16);
    return Math.round(value + (255 - value) * share)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}

/** Deterministic, so a name keeps one colour across reloads. */
export function stringToColor(str: string): string {
  return hslToHex(hashOf(str) % 360, 65, 28);
}

/* Ten hues 36° apart at two lightnesses (OKLCH L 0.40 and 0.55, the lighter
   ring turned 18° off the darker), each as saturated as sRGB allows. Every pair
   is at least 0.05 apart in OKLab, and all keep white text readable. */
export const HOLDER_PALETTE: readonly string[] = [
  '#7f1f29',
  '#6d3704',
  '#574603',
  '#385107',
  '#01563b',
  '#095255',
  '#024e6f',
  '#313e8c',
  '#5b2f7c',
  '#742259',
  '#ab553a',
  '#996605',
  '#767700',
  '#3c8444',
  '#118376',
  '#127e96',
  '#3b73b6',
  '#7163b2',
  '#955697',
  '#a9506c',
];

/** How far apart in OKLab two neighbours' colours have to be to tell at a glance. */
export const NEIGHBOUR_MIN_DISTANCE = 0.15;

function oklab(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((offset) => {
    const c = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363033054 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617808 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** Perceptual distance between two `#rrggbb` colours. */
export function colorDistance(a: string, b: string): number {
  const [x, y] = [oklab(a), oklab(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

/**
 * A colour for every name drawn without its own `color`, unlike the colours of
 * its neighbours: the two people before and the two after it in a row (one
 * person's consecutive terms counting as one), and those whose bars overlap it
 * in time, in every row it appears in. The second ones count so that someone
 * returning after a short spell, or two holders around a brief one, do not
 * look alike. A person keeps one colour on every row.
 *
 * Names are coloured in the order they first appear in time, so a newcomer at
 * the end of the timeline leaves everyone else's colour as it was. Each starts
 * at the palette slot its name hashes to and takes the first colour far enough
 * from its neighbours' (`NEIGHBOUR_MIN_DISTANCE`). When none is, the people two
 * places away are let go, and only failing that does it take the farthest.
 * A `colorShift` of n on the person's bars passes over the first n colours that
 * fit and takes the next, for a person whose colour reads badly.
 *
 * @param groups Every row on offer, not just those shown, so hiding a row
 *   recolours nothing.
 */
export function holderColors(groups: readonly GanttGroup[]): Map<string, string> {
  /* Next to each other or overlapping, and two places apart: the first must differ. */
  const neighbours = new Map<string, Set<string>>();
  const secondNeighbours = new Map<string, Set<string>>();
  const firstSeen = new Map<string, string>();
  const shifts = new Map<string, number>();
  const link = (a: string, b: string, to = neighbours) => {
    if (a === b) return;
    to.get(a)!.add(b);
    to.get(b)!.add(a);
  };

  for (const group of groups) {
    const items = group.items
      .filter((item) => !item.color)
      .sort((a, b) => a.value[0].localeCompare(b.value[0]));
    for (const item of items) {
      const seen = firstSeen.get(item.name);
      if (seen === undefined || item.value[0] < seen) firstSeen.set(item.name, item.value[0]);
      if (!neighbours.has(item.name)) neighbours.set(item.name, new Set());
      if (!secondNeighbours.has(item.name)) secondNeighbours.set(item.name, new Set());
      if (item.colorShift) shifts.set(item.name, item.colorShift);
    }
    /* One entry per run of a person's consecutive terms. */
    const succession = items
      .map((item) => item.name)
      .filter((name, i, names) => i === 0 || names[i - 1] !== name);
    succession.forEach((name, i) => {
      if (i > 0) link(succession[i - 1], name);
      if (i > 1) link(succession[i - 2], name, secondNeighbours);
    });
    items.forEach((item, i) => {
      const end = item.value[1] ?? '9999-12-31';
      for (let j = i + 1; j < items.length && items[j].value[0] < end; j++) {
        link(item.name, items[j].name);
      }
    });
  }

  const order = [...firstSeen.keys()].sort(
    (a, b) => firstSeen.get(a)!.localeCompare(firstSeen.get(b)!) || a.localeCompare(b),
  );
  const colors = new Map<string, string>();
  for (const name of order) {
    const colorsOf = (names: Set<string>) => [...names].flatMap((other) => colors.get(other) ?? []);
    const close = colorsOf(neighbours.get(name)!);
    const all = [...close, ...colorsOf(secondNeighbours.get(name)!)];
    const start = hashOf(name) % HOLDER_PALETTE.length;
    const candidates = HOLDER_PALETTE.map(
      (_, k) => HOLDER_PALETTE[(start + k) % HOLDER_PALETTE.length],
    );
    const nearest = (color: string, taken: string[]) =>
      Math.min(...taken.map((other) => colorDistance(color, other)));
    const fits = (taken: string[]) =>
      candidates.filter((color) => nearest(color, taken) >= NEIGHBOUR_MIN_DISTANCE);
    /* Apart from everyone if it can be, else at least from those right beside it. */
    const fitting = [all, close].map(fits).find((list) => list.length > 0);
    colors.set(
      name,
      fitting
        ? fitting[(shifts.get(name) ?? 0) % fitting.length]
        : candidates.reduce((best, color) =>
            nearest(color, close) > nearest(best, close) ? color : best,
          ),
    );
  }
  return colors;
}
