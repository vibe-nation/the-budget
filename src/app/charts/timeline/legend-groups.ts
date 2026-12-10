import { matchesQuery } from './legend-search';
import {
  institutionName,
  LegendSelection,
  lineColor,
  LineSource,
  lineSource,
} from './timeline-lines';
import { ChartSeries } from './timeline.model';

/** One row of the legend: a series, by name. */
export interface LegendRow {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly shown: boolean;
  /** The full name of the institution the line is about, for its tooltip. */
  readonly fullName?: string;
  /** Eurostat or the budget acts, shown as an icon after the name; none for other sources. */
  readonly source?: LineSource;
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

/** The order of the legend's headings. A group not listed follows them, in the order its first
 *  series comes in `charts.json`, so a new group shows up without being registered here. */
export const GROUP_ORDER: readonly string[] = [
  'Държавни показатели',
  'Съдебна власт',
  'Силови структури',
  'Бюджети на институции',
  'Социални показатели',
  'Здравеопазване',
  'Образование и наука',
  'Обществени медии',
  'Европейски съюз',
];

/* A group's place: its index in GROUP_ORDER, the unlisted ones after, „Други“ last. */
const groupRank = (name: string): number => {
  const listed = GROUP_ORDER.indexOf(name);
  return name === OTHER_GROUP ? GROUP_ORDER.length + 1 : listed < 0 ? GROUP_ORDER.length : listed;
};

/* Rows by name, in the Bulgarian alphabet, capitals and small letters alike. */
const byName = new Intl.Collator('bg', { sensitivity: 'base', numeric: true });

/**
 * The legend's groups, in GROUP_ORDER, then the unlisted ones in the order their first series
 * comes in `charts.json`, with the series of no group last under „Други“. A group lists its rows
 * by name. Every row keeps the colour of its place in `charts`, which the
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
  /* A stable sort keeps the unlisted groups in the order of their first series. */
  const names = [...members.keys()].sort((a, b) => groupRank(a) - groupRank(b));
  const searching = query.trim() !== '';
  return names
    .map((name) => {
      const all = members
        .get(name)!
        .map(({ chart, index }): LegendRow => ({
          id: chart.id,
          name: chart.name,
          color: lineColor(index),
          shown: selection[chart.id] !== false,
          fullName: institutionName(chart),
          source: lineSource(chart),
        }))
        .sort((a, b) => byName.compare(a.name, b.name));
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
