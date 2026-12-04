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
  /** Folded by the reader, and nothing searched: a search opens every group it finds rows in. */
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
  folded: ReadonlySet<string>,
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
        folded: !searching && folded.has(name),
      };
    })
    .filter((group) => group.rows.length);
}

const FOLDED_STORAGE_KEY = 'the-budget.legendFolded';

/* The groups the reader folded, by heading. Those folded, not those open, so that a group
   added later opens until the reader folds it. */
export function readFoldedGroups(): ReadonlySet<string> {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(FOLDED_STORAGE_KEY) ?? '[]');
    return new Set(
      Array.isArray(stored)
        ? stored.filter((name): name is string => typeof name === 'string')
        : [],
    );
  } catch {
    return new Set();
  }
}

export function storeFoldedGroups(folded: ReadonlySet<string>): void {
  try {
    if (folded.size) localStorage.setItem(FOLDED_STORAGE_KEY, JSON.stringify([...folded]));
    else localStorage.removeItem(FOLDED_STORAGE_KEY);
  } catch {
    /* Lost on reload; the groups open again. */
  }
}
