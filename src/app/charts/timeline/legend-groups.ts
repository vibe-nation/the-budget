import { matchesQuery } from './legend-search';
import { LegendSelection, lineColor } from './timeline-lines';
import { ChartSeries } from './timeline.model';

/** One row of the legend: a series, by name. */
export interface LegendRow {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly shown: boolean;
}

/** A heading of the legend and the rows under it. */
export interface LegendGroup {
  /** The heading, as `chart-extras.json` names it; „Други“ for series without one. */
  readonly name: string;
  /** The rows the search lists, or every row with nothing searched. */
  readonly rows: readonly LegendRow[];
  /** The colours of the group's lines that are on, the search aside: shown on a folded heading. */
  readonly shownColors: readonly string[];
  /** Not open, and nothing searched: a search opens every group it finds rows in. */
  readonly folded: boolean;
}

/** The heading of the series no group claims. */
export const OTHER_GROUP = 'Други';

/**
 * The legend's groups, in the order their first series comes in `charts.json`, with the series
 * of no group last under „Други“. Every row keeps the colour of its place in `charts`, which the
 * chart draws its line in. Groups the search finds nothing in are left out. With no group named
 * at all the whole list is one group without a heading (`name` empty).
 */
export function legendGroups(
  charts: readonly ChartSeries[],
  selection: LegendSelection,
  query: string,
  open: ReadonlySet<string>,
): LegendGroup[] {
  const grouped = charts.some((chart) => chart.group);
  const members = new Map<string, { chart: ChartSeries; index: number }[]>();
  charts.forEach((chart, index) => {
    const name = grouped ? (chart.group ?? OTHER_GROUP) : '';
    members.set(name, [...(members.get(name) ?? []), { chart, index }]);
  });
  /* „Други“ last, wherever its first series stands. */
  const names = [...members.keys()].sort(
    (a, b) => Number(a === OTHER_GROUP) - Number(b === OTHER_GROUP),
  );
  const searching = query.trim() !== '';
  return names
    .map((name) => {
      const all = members.get(name)!.map(({ chart, index }): LegendRow => ({
        id: chart.id,
        name: chart.name,
        color: lineColor(index),
        shown: selection[chart.id] !== false,
      }));
      return {
        name,
        rows: all.filter((row) => matchesQuery(row.name, query)),
        shownColors: all.filter(({ shown }) => shown).map(({ color }) => color),
        /* The unnamed group has no heading to open it by. */
        folded: !searching && name !== '' && !open.has(name),
      };
    })
    .filter((group) => group.rows.length);
}

/** The groups open on a first visit; the rest start folded, so the legend opens short. */
export const DEFAULT_OPEN_GROUPS: ReadonlySet<string> = new Set(['Държавни показатели']);

const OPEN_STORAGE_KEY = 'the-budget.legendOpen';
/* Kept the folded groups before the legend opened with most of them folded. */
const OLD_FOLDED_STORAGE_KEY = 'the-budget.legendFolded';

/* The groups open, by heading: those the reader left open, or the default ones on a first
   visit. Those open, not those folded, so that a group added later starts folded too. */
export function readOpenGroups(): ReadonlySet<string> {
  try {
    const kept = localStorage.getItem(OPEN_STORAGE_KEY);
    if (kept === null) return DEFAULT_OPEN_GROUPS;
    const stored: unknown = JSON.parse(kept);
    return Array.isArray(stored)
      ? new Set(stored.filter((name): name is string => typeof name === 'string'))
      : DEFAULT_OPEN_GROUPS;
  } catch {
    return DEFAULT_OPEN_GROUPS;
  }
}

export function storeOpenGroups(open: ReadonlySet<string>): void {
  try {
    localStorage.setItem(OPEN_STORAGE_KEY, JSON.stringify([...open]));
    localStorage.removeItem(OLD_FOLDED_STORAGE_KEY);
  } catch {
    /* Lost on reload; the default groups open again. */
  }
}
