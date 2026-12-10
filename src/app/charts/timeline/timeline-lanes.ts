import moment from 'moment';

import { GanttGroup, GanttItem } from './timeline.model';

const LANE_OVERLAP_TOLERANCE_MS = 10 * 24 * 3600 * 1000;
const OVERLAP_THRESHOLD_DAYS = 31;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Which lane of its row each bar sits in; bars that overlap get their own. A bar that
    belongs to a person already in a free lane goes back into it. */
export function assignLanes(items: readonly GanttItem[]): number[] {
  const lanes: number[] = new Array(items.length).fill(0);
  const laneEnds: number[] = [];
  const laneHolders: string[] = [];

  const sorted = items
    .map((item, idx) => ({ idx, from: +new Date(item.value[0]) }))
    .sort((a, b) => a.from - b.from);

  sorted.forEach(({ idx, from }) => {
    const end = items[idx].value[1];
    const to = end === null ? Date.now() : +new Date(end);
    const name = items[idx].name;
    const isFree = (lane: number) => from >= laneEnds[lane] - LANE_OVERLAP_TOLERANCE_MS;
    const ownLane = laneHolders.findIndex((holder, lane) => holder === name && isFree(lane));
    let lane = ownLane !== -1 ? ownLane : laneEnds.findIndex((_, lane) => isFree(lane));
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = to;
    laneHolders[lane] = name;
    lanes[idx] = lane;
  });

  return lanes;
}

export function laneCount(group: GanttGroup): number {
  return group.items.length ? Math.max(...assignLanes(group.items)) + 1 : 1;
}

/** The stretch of time in view, in epoch milliseconds. */
export interface LaneWindow {
  readonly from: number;
  readonly to: number;
}

/**
 * Where each lane of a row is drawn: its place among the row's lanes kept, or -1
 * for one dropped. A lane with no bar in `window` is dropped, so the rows hold no
 * empty lanes for the stretch in view; the first is always kept, for the row's
 * name. The lanes kept stay in their order, so a bar never moves to another.
 * An ongoing bar runs on without end: the term after it is drawn in its lane.
 */
export function keptLanes(group: GanttGroup, window?: LaneWindow): number[] {
  const count = laneCount(group);
  if (!window) return Array.from({ length: count }, (_, lane) => lane);
  const used = new Array<boolean>(count).fill(false);
  used[0] = true;
  const lanes = assignLanes(group.items);
  group.items.forEach((item, idx) => {
    const from = +new Date(item.value[0]);
    const to = item.value[1] === null ? Infinity : +new Date(item.value[1]);
    if (from <= window.to && to >= window.from) used[lanes[idx]] = true;
  });
  let next = 0;
  return used.map((isUsed) => (isUsed ? next++ : -1));
}

export interface GanttCategories {
  /** One label per lane. A lane that continues a row is `\0`-prefixed and prints nothing. */
  readonly labels: string[];
  readonly isGroupStart: boolean[];
}

/** The lanes of `groups`, without those `keptLanes` drops for `window`. */
export function buildGanttCategories(
  groups: readonly GanttGroup[],
  window?: LaneWindow,
): GanttCategories {
  const labels: string[] = [];
  const isGroupStart: boolean[] = [];

  groups.forEach((group) => {
    const lanes = keptLanes(group, window).filter((lane) => lane >= 0).length;
    for (let lane = 0; lane < lanes; lane++) {
      labels.push(lane === 0 ? group.name : `\0${group.name}`);
      isGroupStart.push(lane === 0);
    }
  });

  return { labels, isGroupStart };
}

/** Which lanes `window` keeps across `groups`, as a key equal for equal layouts. */
export const laneKey = (groups: readonly GanttGroup[], window?: LaneWindow): string =>
  groups.map((group) => `${group.name}:${keptLanes(group, window).join(',')}`).join('|');

/* A date no source pins down is only known to the month. When two such dates
   collide — the outgoing holder "ended" just after the next one "began" — both
   move to mid-month, so a guess at the day cannot open a lane of its own. */
export function adjustImpreciseOverlaps(groups: readonly GanttGroup[]): void {
  groups.forEach((group) => {
    const items = [...group.items].sort((a, b) => +new Date(a.value[0]) - +new Date(b.value[0]));

    for (let k = 0; k < items.length - 1; k++) {
      const a = items[k];
      const b = items[k + 1];

      if (a.value[1] === null) continue;

      const aEnd = +new Date(a.value[1]);
      const bStart = +new Date(b.value[0]);

      if (aEnd < bStart) continue;
      if ((aEnd - bStart) / MS_PER_DAY >= OVERLAP_THRESHOLD_DAYS) continue;
      if (!isEndImprecise(a) || !isStartImprecise(b)) continue;

      a.value[1] = toMidMonth(a.value[1]);
      b.value[0] = toMidMonth(b.value[0]);
    }
  });
}

function isStartImprecise(item: GanttItem): boolean {
  const sources = item.sources ?? [];
  return sources.length > 0 && sources.every((source) => !source.from?.date);
}

function isEndImprecise(item: GanttItem): boolean {
  const sources = item.sources ?? [];
  return sources.length > 0 && sources.every((source) => !source.to?.date);
}

function toMidMonth(date: string): string {
  return moment(date).date(15).format('YYYY-MM-DD');
}
