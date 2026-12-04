import { Portrait, portraitOf } from '../../persons/persons';
import { readNames, storeNames } from './role-order';
import { eventTooltip } from './timeline-events';
import { humanDate, shortDate } from './timeline-format';
import {
  DEFAULT_LINE_SHAPE,
  LegendSelection,
  LineShape,
  PERCENT_AXIS,
  buildLineSeries,
  displayValue,
  isStepped,
  unitSuffix,
} from './timeline-lines';
import { DEFAULT_MONEY, MoneyView, formatNumber, isMoney, moneySuffix } from './timeline-money';
import {
  BarContent,
  ChartPoint,
  ChartSeries,
  Hypothesis,
  HypothesisHighlight,
  HypothesisPoint,
  HypothesisReading,
  HypothesisSegment,
  HypothesisSeries,
  HypothesisVerticalLine,
  PersonEntry,
  Source,
} from './timeline.model';

/** The file the hypotheses come from. */
export const HYPOTHESES_URL = 'data/hypotheses.json';

/** Every hypothesis is drawn in the page's ink, apart from the data's colours. */
export const HYPOTHESIS_COLOR = '#0f1115';

/* The shown ones rather than the hidden: a hypothesis is not data, so one added later opens
   hidden until the reader asks for it in the FactCheck table. */
const SHOWN_HYPOTHESES_STORAGE_KEY = 'the-budget.shownHypotheses';
export const readStoredShownHypotheses = (): ReadonlySet<string> =>
  new Set(readNames(SHOWN_HYPOTHESES_STORAGE_KEY));
export const storeShownHypotheses = (shown: ReadonlySet<string>): void =>
  storeNames(SHOWN_HYPOTHESES_STORAGE_KEY, shown);

/* One hypothesis is shown at a time: each brings its own notes, highlights and lines, which
   would mix with another's on the chart. */

/** The hypotheses shown once `id` is switched: it alone if it was off, none if it was on. */
export const switchedHypothesis = (shown: ReadonlySet<string>, id: string): ReadonlySet<string> =>
  new Set(shown.has(id) ? [] : [id]);

/** At most one of `shown`: the first in `ids`' order, for a stored set or an address naming more. */
export function oneHypothesis(
  shown: ReadonlySet<string>,
  ids: readonly string[],
): ReadonlySet<string> {
  const first = ids.find((id) => shown.has(id));
  return new Set(first === undefined ? [] : [first]);
}

/** The hypotheses hung on the series, in their order. */
export const hypothesesOf = (charts: readonly ChartSeries[]): readonly HypothesisSeries[] =>
  charts.flatMap((chart) => chart.hypotheses ?? []);

/** The legend entries of the hypotheses: each on only when the reader has it shown and, by
 *  `lines`, its line is on. Read against its line, it goes off with it, and so do its points and
 *  the red stretches named by it: its own, and a lit note's claim. */
export const hypothesisLegend = (
  charts: readonly ChartSeries[],
  shown: ReadonlySet<string>,
  lines: LegendSelection = {},
): LegendSelection =>
  Object.fromEntries(
    charts.flatMap((chart) =>
      (chart.hypotheses ?? []).map(({ id }) => [id, shown.has(id) && lines[chart.id] !== false]),
    ),
  );

/** Whether a reading bears a point out: equal to its exact value, or strictly within its bounds. */
export function holdsAt({ value, above, below }: HypothesisPoint, actual: number): boolean {
  if (value !== undefined) return actual === value;
  return (above === undefined || actual > above) && (below === undefined || actual < below);
}

/**
 * The value the line would show were the point true: its exact value; otherwise the reading where
 * it keeps within the bounds, and past a bound the bound itself, as near to the reading as the
 * hypothesis allows. A bound alone gives no value, so without a reading there is none.
 */
export function hypothesisValue(point: HypothesisPoint, actual: number | null): number | null {
  if (point.value !== undefined) return point.value;
  if (actual === null) return null;
  if (point.above !== undefined && actual <= point.above) return point.above;
  if (point.below !== undefined && actual >= point.below) return point.below;
  return actual;
}

/** A hypothesis read against its line. It takes the line's unit, axis and whole-year drawing. */
export function hypothesisSeries(chart: ChartSeries, hypothesis: Hypothesis): HypothesisSeries {
  const actualAt = new Map(chart.data.map(({ date, value }) => [date, value]));
  const drawn = hypothesis.data.flatMap((point) => {
    const actual = actualAt.get(point.date) ?? null;
    const value = hypothesisValue(point, actual);
    const reading: HypothesisReading = {
      point,
      actual,
      holds: actual === null ? null : holdsAt(point, actual),
    };
    return value === null ? [] : [{ value, reading }];
  });
  const { axis, wholeYear } = chart.meta ?? {};
  return {
    id: `hypothesis-${hypothesis.id}`,
    name: hypothesis.statement,
    unit: chart.unit,
    meta: { ...(axis ? { axis } : {}), ...(wholeYear ? { wholeYear } : {}) },
    data: drawn.map(({ value, reading }) => ({ date: reading.point.date, value })),
    hypothesis,
    readings: drawn.map(({ reading }) => reading),
  };
}

/** Each series with the hypotheses that name it in `chartId`. */
export function attachHypotheses(
  charts: readonly ChartSeries[],
  hypotheses: readonly Hypothesis[],
): ChartSeries[] {
  return charts.map((chart) => {
    const own = hypotheses.filter(({ chartId }) => chartId === chart.id);
    return own.length
      ? { ...chart, hypotheses: own.map((hypothesis) => hypothesisSeries(chart, hypothesis)) }
      : chart;
  });
}

export const isHypothesis = (chart: ChartSeries): chart is HypothesisSeries =>
  'hypothesis' in chart;

const year = (date: string) => Number(date.slice(0, 4));
const daysInYear = (date: string) =>
  new Date(Date.UTC(year(date), 1, 29)).getUTCMonth() === 1 ? 366 : 365;

/* The points in runs without a gap: a whole-year line breaks where a year is missing, and
   another kind of line has no step to go by, so it stays one run. */
function runsOf(series: HypothesisSeries, stepped: boolean): number[][] {
  const runs: number[][] = [];
  series.data.forEach(({ date }, index) => {
    const previous = series.data[index - 1];
    const breaks = !previous || (!!series.meta?.wholeYear && year(date) - year(previous.date) > 1);
    if (breaks) runs.push([index]);
    else runs.at(-1)!.push(index);
  });
  return stepped || series.meta?.wholeYear ? runs : [series.data.map((_, index) => index)];
}

/* A true minus, as on the series' own tooltip. */
const tooltipNumber = (value: number) => formatNumber(value).replace('-', '−');

/** What a point says the value is, in the reader's units: „над 0%“, „под 3%“, „между 0% и 3%“ or one value. */
export function pointClaim(
  { value, above, below }: HypothesisPoint,
  convert: (value: number) => number,
  suffix: string,
): string {
  const shown = (amount: number) => `${tooltipNumber(convert(amount))}${suffix}`;
  if (value !== undefined) return shown(value);
  if (above !== undefined && below !== undefined) return `между ${shown(above)} и ${shown(below)}`;
  return above !== undefined ? `над ${shown(above)}` : `под ${shown(below!)}`;
}

/** Text from the data files, made safe to put into a tooltip's HTML. */
const escapeHtml = (text: string) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/* Who said it and where: „Тошко Йорданов, bTV“, or the source's name without either. */
const sourceBy = ({ name, author, media }: Source): string =>
  [author, media].filter(Boolean).join(', ') || name;

/** The moment a video link opens at, from its `t=263s` or `t=263`: „4:23“. */
export function linkTime(url: string): string | null {
  const seconds = /[?&#]t=(\d+)s?(?:&|$)/.exec(url)?.[1];
  if (seconds === undefined) return null;
  const total = Number(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** The links that open a video at a moment, named by the moment, „4:23“, and titled by the
 *  moment over who said it there: a hypothesis can be said by more than one person. */
export const timestampLinks = ({
  sources = [],
}: {
  readonly sources?: readonly Source[];
}): { label: string; url: string; title: string }[] =>
  sources.flatMap((source) => {
    const url = source.link?.[0];
    const time = url && linkTime(url);
    return time ? [{ label: time, url, title: `${time}\n${sourceBy(source)}` }] : [];
  });

/** Every source's link, once an address, for the table's „виж“: titled by who is quoted there
 *  and, for a video, the moment it opens at, „4:23“, which is also its label. */
export function sourceLinks({
  sources = [],
}: {
  readonly sources?: readonly Source[];
}): { label: string; url: string; title: string }[] {
  const byUrl = new Map<string, Source[]>();
  for (const source of sources) {
    const url = source.link?.[0];
    if (url) byUrl.set(url, [...(byUrl.get(url) ?? []), source]);
  }
  return [...byUrl].map(([url, quoted]) => {
    const time = linkTime(url);
    const by = quoted.map(sourceBy).join('; ');
    return { label: time ?? '', url, title: time ? `${by}, ${time}` : by };
  });
}

/** A quote split from the locator it ends on in `[…]`. */
const splitQuote = (quote: string): { text: string; locator: string | null } => {
  const [, text, locator] = /^(.*?)\s*(?:\[([^\]]*)\])?\s*$/s.exec(quote)!;
  return { text, locator: locator ?? null };
};

/** A stretch of a quote: plain words, or a note's trigger, with the note's place. */
export interface QuotePart {
  readonly text: string;
  readonly highlight: number | null;
  /** Later notes with the very same trigger: the words are lit while any of them is. A click
   *  still lights `highlight`. */
  readonly sharedWith?: readonly number[];
}

/**
 * A quote cut at the notes' triggers, each where it first appears. A trigger the quote lacks, or
 * one overlapping an earlier one, is left out, unless it is the same words, which the earlier
 * part then shares. The parts joined give back the quote.
 */
export function quoteParts(
  text: string,
  highlights: readonly Pick<HypothesisHighlight, 'trigger'>[] = [],
): QuotePart[] {
  const found = highlights
    .flatMap(({ trigger }, highlight) => {
      const at = trigger ? text.indexOf(trigger) : -1;
      return at < 0 ? [] : [{ at, end: at + trigger!.length, highlight }];
    })
    .sort((a, b) => a.at - b.at);
  const parts: QuotePart[] = [];
  let cursor = 0;
  let last: { at: number; end: number; shared: number[] } | null = null;
  for (const { at, end, highlight } of found) {
    if (last && at === last.at && end === last.end) last.shared.push(highlight);
    if (at < cursor) continue;
    if (at > cursor) parts.push({ text: text.slice(cursor, at), highlight: null });
    last = { at, end, shared: [] };
    parts.push({ text: text.slice(at, end), highlight, sharedWith: last.shared });
    cursor = end;
  }
  if (cursor < text.length || !parts.length) {
    parts.push({ text: text.slice(cursor), highlight: null });
  }
  return parts.map(({ sharedWith, ...part }) =>
    sharedWith?.length ? { ...part, sharedWith } : part,
  );
}

/** A stretch of the retelling, with the sources of what it says, when its note gives any. */
export interface RealityPart extends QuotePart {
  readonly links?: readonly {
    readonly label: string;
    readonly url: string;
    readonly title: string;
  }[];
}

/** A note's `realitySources`, each linked as „източник“. A line of the chart is titled by its
 *  name and links its first source's first link, whatever the source: a saved Eurostat view
 *  when `chart-extras.json` gives one. A source of its own is titled by its name over its
 *  medium. An unknown line links nothing. */
export const realityLinks = (
  { realitySources = [] }: Pick<HypothesisHighlight, 'realitySources'>,
  charts: readonly ChartSeries[] = [],
): { label: string; url: string; title: string }[] =>
  realitySources.flatMap((source) => {
    if ('chartId' in source) {
      const chart = charts.find(({ id }) => id === source.chartId);
      const url = chart?.sources?.[0]?.url[0];
      return chart && url ? [{ label: 'източник', url, title: chart.name }] : [];
    }
    const url = source.link?.[0];
    return url
      ? [{ label: 'източник', url, title: [source.name, source.media].filter(Boolean).join('\n') }]
      : [];
  });

/* The retelling cut at the notes' reality triggers. A part is lit too while the note that first
   has its note's quote trigger is, so a note split into parts lights them all. */
function realityParts(
  reality: string,
  notes: readonly HypothesisHighlight[],
  charts: readonly ChartSeries[],
): RealityPart[] {
  return quoteParts(
    reality,
    notes.map(({ realityTrigger }) => ({ trigger: realityTrigger })),
  ).map((part) => {
    const trigger = part.highlight === null ? undefined : notes[part.highlight].trigger;
    const owner = trigger ? notes.findIndex((note) => note.trigger === trigger) : -1;
    const links = part.highlight === null ? [] : realityLinks(notes[part.highlight], charts);
    const sourced = links.length ? { ...part, links } : part;
    return owner < 0 || owner === part.highlight
      ? sourced
      : { ...sourced, sharedWith: [...(part.sharedWith ?? []), owner] };
  });
}

/** One time the hypothesis was said: by whom, in their words, where and when. */
export interface Saying {
  readonly author: string;
  /** The author's face, or their initials; null when the source names no one. */
  readonly portrait: Portrait | null;
  readonly text: string;
  /** The quote cut at the notes' triggers, each with the video moments of its notes; whole, in
   *  one part, when it lights the chart itself. */
  readonly parts: readonly RealityPart[];
  /** „Канал 3, 7 февруари 2025 г.“: the medium and the day, whichever are known. */
  readonly where: string;
  readonly url: string | null;
  readonly time: string | null;
  /** Its source's place among the hypothesis' sources, when its quote lights the chart. */
  readonly highlight: number | null;
}

/* The quote cut at the notes' triggers, each part followed by the video moments of the notes it
   lights, once a moment. A note with no text of its own, read only from the quote, links too. */
function quoteLinked(text: string, notes: readonly HypothesisHighlight[] = []): RealityPart[] {
  return quoteParts(text, notes).map((part) => {
    if (part.highlight === null) return part;
    const all = [part.highlight, ...(part.sharedWith ?? [])].flatMap((index) =>
      timestampLinks(notes[index]),
    );
    const links = all.filter((link, i) => all.findIndex((other) => other.url === link.url) === i);
    return links.length ? { ...part, links } : part;
  });
}

/* Each source that quotes the words: the same claim, in each speaker's own wording. */
const sayingsOf = (
  { sources = [], highlights }: Hypothesis,
  persons: readonly PersonEntry[],
): Saying[] =>
  sources.flatMap((source, index) => {
    if (!source.quote) return [];
    const url = source.link?.[0] ?? null;
    const { text } = splitQuote(source.quote);
    return [
      {
        author: source.author ?? '',
        portrait: source.author ? portraitOf(source.author, persons) : null,
        text,
        parts: source.highlight ? [{ text, highlight: null }] : quoteLinked(text, highlights),
        where: [source.media, source.date && humanDate(source.date)].filter(Boolean).join(', '),
        url,
        time: url && linkTime(url),
        highlight: source.highlight ? index : null,
      },
    ];
  });

/** The first quote the sources carry, split from the locator it ends on in `[…]`. One is
 *  enough for a tooltip; the table links every source. */
export function sourceQuote({
  sources = [],
}: Hypothesis): { text: string; locator: string | null } | null {
  const quote = sources.find((source) => source.quote)?.quote;
  return quote ? splitQuote(quote) : null;
}

/* Who said it and when, for the tooltip, which a reader cannot click into. */
const sourceLine = ({ sources = [] }: Hypothesis): string =>
  sources
    .map((source) =>
      [sourceBy(source), source.date && humanDate(source.date)].filter(Boolean).join(', '),
    )
    .join('; ');

const VERDICT = {
  true: { text: 'Отговаря', mark: '✓' },
  false: { text: 'Не отговаря', mark: '✗' },
  null: { text: 'Няма данни', mark: '–' },
} as const;

function hypothesisTooltip(
  series: HypothesisSeries,
  reading: HypothesisReading,
  marker: string,
  convert: (value: number) => number,
  suffix: string,
): string {
  const { point, actual, holds } = reading;
  const { statement, scope } = series.hypothesis;
  const verdict = VERDICT[`${holds}`];
  const source = sourceLine(series.hypothesis);
  const quote = sourceQuote(series.hypothesis);
  const quotes = quote
    ? `<div style="margin-top:6px;padding:0 14px;font-size:13px;font-style:italic;color:#334155;">„${escapeHtml(quote.text)}“${quote.locator ? `<span style="font-style:normal;color:#64748b;"> [${escapeHtml(quote.locator)}]</span>` : ''}</div>`
    : '';
  const scopeLabel = 'role' in scope ? `${escapeHtml(scope.name)}, дни на поста` : 'Дни в периода';
  const row = (label: string, value: string) =>
    `<div style="display:flex;justify-content:space-between;gap:16px;margin-top:6px;padding:0 14px;font-size:14px;"><span style="color:#64748b;">${label}</span><span style="font-weight:700;color:#0f1115;font-variant-numeric:tabular-nums;">${value}</span></div>`;
  return `<div style="font-family:'Sofia Sans',sans-serif;max-width:420px;min-width:240px;padding:12px 0 0;white-space:normal;word-wrap:break-word;line-height:1.3;">
      <div style="padding:0 14px;font-size:12px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:#64748b;">${marker}Хипотеза · ${series.meta?.wholeYear ? `${year(point.date)} г.` : shortDate(point.date)}</div>
      <div style="margin-top:6px;padding:0 14px;font-size:14px;font-weight:700;color:#0f1115;">${escapeHtml(statement)}</div>
      ${quotes}
      ${row('По хипотезата', pointClaim(point, convert, suffix))}
      ${row('Реално', actual === null ? 'няма данни' : `${tooltipNumber(convert(actual))}${suffix}`)}
      ${row(scopeLabel, `${point.daysCovered} от ${daysInYear(point.date)}`)}
      ${source ? `<div style="margin-top:8px;padding:0 14px;font-size:12px;color:#64748b;">Източник: ${escapeHtml(source)}</div>` : ''}
      <div data-holds="${holds}" style="margin-top:11px;padding:8px 14px 10px;background:#f1f5f9;color:#0f1115;font-weight:700;">${verdict.mark} ${verdict.text}</div>
    </div>`;
}

/**
 * A hypothesis drawn beside its line: thin, dashed and red, and switched on its own, from the
 * FactCheck table, by its own name. A point the line does not bear out is marked as a larger hollow
 * red circle.
 */
export function buildHypothesisSeries(
  series: HypothesisSeries,
  money: MoneyView = DEFAULT_MONEY,
  shape: LineShape = DEFAULT_LINE_SHAPE,
) {
  const color = HYPOTHESIS_COLOR;
  const stepped = isStepped(series, shape);
  const convert = displayValue(series, money);
  const suffix = unitSuffix(series, money);
  const item = (point: ChartPoint, index: number) => {
    const reading = series.readings[index];
    const value = convert(point.value);
    return {
      content: { date: point.date, value },
      value: [point.date, value],
      ...(reading.holds === false
        ? {
            symbol: 'emptyCircle',
            symbolSize: 11,
            itemStyle: { color: CLAIM_COLOR, borderColor: CLAIM_COLOR, borderWidth: 2 },
          }
        : {}),
    };
  };
  /* Each run starts on its first reading, with nothing drawn before it: unlike the line itself,
     the claim does not open on the close of the year before. */
  const data = runsOf(series, stepped).flatMap((run, index) => [
    ...(index ? [{ value: [series.data[run[0]].date, null] }] : []),
    ...run.map((at) => item(series.data[at], at)),
  ]);

  return {
    ...buildLineSeries(series, money, false, color, null, shape),
    name: series.id,
    label: { show: false },
    emphasis: { focus: 'series', label: { show: false } },
    lineStyle: {
      color: CLAIM_COLOR,
      type: 'dashed',
      width: 1,
      /* Points alone: the line is there to be hovered, but never seen. */
      ...(series.hypothesis.pointsOnly ? { opacity: 0 } : {}),
    },
    tooltip: {
      formatter: (params: any) => {
        const index = series.data.findIndex(({ date }) => date === params.data.content?.date);
        return index < 0
          ? ''
          : hypothesisTooltip(series, series.readings[index], params.marker, convert, suffix);
      },
    },
    /* Hidden, it keeps its series, so the legend still switches it, with nothing drawn. */
    data: series.hypothesis.hideLine ? [] : data,
  };
}

/* Each author and each date once: the sources of one statement share them, as a video and its
   write-up do. */
const unique = (values: readonly (string | undefined)[]) => [...new Set(values.filter(Boolean))];
const statedBy = ({ author, sources = [] }: Hypothesis, persons: readonly PersonEntry[]) => {
  /* Its own author first: its sources may quote the one it answers too. */
  const speakers = author !== undefined ? [author] : unique(sources.map(({ author }) => author));
  return {
    author: speakers.join(', '),
    portraits: speakers.filter(Boolean).map((name) => portraitOf(name!, persons)),
    date: unique(sources.map(({ date }) => date))
      .map((date) => shortDate(date!))
      .join(', '),
  };
};

/* The day a statement was first made: the earliest of its sources', ISO so it sorts as text. */
const firstSaid = ({ sources = [] }: Hypothesis): string | undefined =>
  sources
    .map(({ date }) => date)
    .filter((date): date is string => !!date)
    .sort()[0];

/* The newest statement first; one without a day after every dated one, in its own order. */
const newestFirst = (a: HypothesisSeries, b: HypothesisSeries): number => {
  const [da, db] = [firstSaid(a.hypothesis), firstSaid(b.hypothesis)];
  if (da === db) return 0;
  if (da === undefined) return 1;
  if (db === undefined) return -1;
  return da < db ? 1 : -1;
};

/** A hypothesis in the FactCheck table above the chart. */
export interface HypothesisRow {
  readonly id: string;
  readonly statement: string;
  /** The statement's sources, a link each in the table's source column. */
  readonly links: readonly {
    readonly label: string;
    readonly url: string;
    readonly title: string;
  }[];
  /** Who made the statement, and when, from its sources; empty without any. */
  readonly author: string;
  /** The faces of who made it, one each, in the order `author` names them. */
  readonly portraits: readonly Portrait[];
  readonly date: string;
  /** Whether its line is drawn: a click on the row switches it. */
  readonly shown: boolean;
  /** The text under the table that explains its black line, a line per year. */
  readonly description: readonly string[];
  /** The quote retold with what really happened, cut at the notes' `realityTrigger`s; empty
   *  without one. */
  readonly reality: readonly RealityPart[];
  /** The notes under its explanation, each clicked to point at the chart, with the
   *  moments of the videos it cites. A note with no text is left out; `index` is its place
   *  among all the hypothesis' notes. */
  readonly highlights: readonly {
    readonly index: number;
    readonly text: string;
    /** Later notes with the same trigger, whose words it shares: it is lit while any of them is. */
    readonly sharedWith?: readonly number[];
    readonly links: readonly {
      readonly label: string;
      readonly url: string;
      readonly title: string;
    }[];
  }[];
  /** Who said it, each in their own words, from the sources that quote them. */
  readonly sayings: readonly Saying[];
}

/** Every hypothesis, a row each, the newest statement first. One switched off keeps its row, so it can be
 *  switched back on from there. `persons` gives the speakers their portraits. */
export const hypothesisRows = (
  charts: readonly ChartSeries[],
  shown: ReadonlySet<string>,
  persons: readonly PersonEntry[] = [],
): HypothesisRow[] =>
  [...hypothesesOf(charts)].sort(newestFirst).map(({ id, hypothesis }) => ({
    id,
    statement: hypothesis.statement,
    links: sourceLinks(hypothesis),
    ...statedBy(hypothesis, persons),
    shown: shown.has(id),
    description: hypothesis.description ?? [],
    reality: hypothesis.reality
      ? realityParts(hypothesis.reality, hypothesis.highlights ?? [], charts)
      : [],
    highlights: (hypothesis.highlights ?? []).flatMap((note, index, notes) => {
      if (!note.text) return [];
      const sharedWith = note.trigger
        ? notes.flatMap(({ trigger }, other) =>
            other > index && trigger === note.trigger ? [other] : [],
          )
        : [];
      return [
        {
          index,
          text: note.text,
          links: timestampLinks(note),
          ...(sharedWith.length ? { sharedWith } : {}),
        },
      ];
    }),
    sayings: sayingsOf(hypothesis, persons),
  }));

/* As the events' day lines: over the bars, and under the data lines in the line grid. */
const GANTT_GRID = 0;
const LINE_GRID = 1;

/**
 * The days a hypothesis marks, its own and the days its sources were published, across both
 * grids. They go by the hypothesis' own name, so its FactCheck switch shows and hides them with
 * its line.
 */
export function buildHypothesisVerticalLines(series: HypothesisSeries) {
  const lines = series.hypothesis.verticalLines ?? [];
  return [
    ...(lines.length ? verticalLineSeries(`${series.id}:lines`, series.id, lines) : []),
    ...sourceLineSeries(series),
  ];
}

/** A source's day: grey and dashed, so it is not read as a budget's edge. */
export const SOURCE_LINE_STYLE = { color: '#6b7280', type: 'dashed', width: 2 } as const;

/** What the card group of a source's day reads. */
export const SOURCE_GROUP = 'Изказване';

/**
 * The day each source was published, once however many sources share it. Clicked in the line
 * grid, it opens a card with the sources of that day, as an event's day line does; over the bars
 * it is only seen.
 */
function sourceLineSeries(series: HypothesisSeries) {
  const sources = series.hypothesis.sources ?? [];
  const days = [...new Set(sources.map(({ date }) => date))].filter(
    (date): date is string => !!date,
  );
  if (!days.length) return [];
  const data = days.map((date) => {
    const said = sources.filter((source) => source.date === date);
    const at = +new Date(date);
    const content: BarContent = {
      id: `${series.id}|source|${date}`,
      group: SOURCE_GROUP,
      name: said[0].name,
      description: series.hypothesis.statement,
      sources: said,
      from: at,
      to: at,
    };
    return { name: `${SOURCE_GROUP}, ${shortDate(date)}`, xAxis: at, content };
  });
  return verticalLineSeries(`${series.id}:sources`, series.id, data).map((drawn) => {
    const overBars = drawn.xAxisIndex === GANTT_GRID;
    return {
      ...drawn,
      markLine: {
        ...drawn.markLine,
        silent: overBars,
        /* Grey and dashed, apart from the solid black days a hypothesis marks itself. */
        lineStyle: SOURCE_LINE_STYLE,
        emphasis: { lineStyle: { ...SOURCE_LINE_STYLE, width: 4 } },
        ...(overBars ? {} : { tooltip: { formatter: eventTooltip } }),
      },
    };
  });
}

function verticalLineSeries(
  idPrefix: string,
  name: string,
  lines: readonly (HypothesisVerticalLine | { name: string; xAxis: number; content: BarContent })[],
) {
  return [GANTT_GRID, LINE_GRID].map((grid) => ({
    id: `${idPrefix}:${grid}`,
    type: 'line',
    name,
    data: [],
    xAxisIndex: grid,
    yAxisIndex: grid,
    markLine: {
      /* Only seen: no hover, no tooltip. */
      silent: true,
      z: grid === GANTT_GRID ? 15 : 2,
      animation: false,
      symbol: 'none',
      lineStyle: { color: '#000000', type: 'solid', width: 1 },
      emphasis: { disabled: true },
      label: {
        show: grid === LINE_GRID,
        position: 'insideEndTop',
        formatter: '{b}',
        color: HYPOTHESIS_COLOR,
        fontFamily: 'Sofia Sans',
        fontSize: 12,
        backgroundColor: 'rgba(255, 255, 255, 0.85)',
        padding: [1, 3],
      },
      /* Epochs, as the bars' UTC days, rather than date strings ECharts reads as local midnight. */
      data: lines.map((line) =>
        'xAxis' in line ? line : { name: line.label, xAxis: +new Date(line.date) },
      ),
    },
  }));
}

const DAY = 86_400_000;
/* Light enough for the lines to read through, as the events' bands. */
const BUDGET_FILL = 'rgba(15, 17, 21, 0.07)';

/**
 * The budget years a hypothesis shades, across both grids: under the bars, as the events'
 * bands are, and under the lines. They go by the hypothesis' own name, so its FactCheck switch
 * shows and hides them with its line.
 */
export function buildHypothesisBudgets(series: HypothesisSeries) {
  const budgets = series.hypothesis.budgets ?? [];
  if (!budgets.length) return [];
  return [GANTT_GRID, LINE_GRID].map((grid) => ({
    id: `${series.id}:budgets:${grid}`,
    type: 'line',
    name: series.id,
    data: [],
    xAxisIndex: grid,
    yAxisIndex: grid,
    markArea: {
      silent: true,
      z: grid === GANTT_GRID ? 5 : 1,
      animation: false,
      emphasis: { disabled: true },
      itemStyle: { color: BUDGET_FILL, borderColor: 'rgba(15, 17, 21, 0.35)', borderWidth: 1 },
      label: {
        show: grid === LINE_GRID,
        /* Upright, as the events' bands are: a budget is often too short for a level name. */
        position: 'inside',
        rotate: 90,
        color: HYPOTHESIS_COLOR,
        fontFamily: 'Sofia Sans',
        fontSize: 12,
      },
      /* Epochs, as the bars' UTC days; the band takes in the whole of its last day. */
      data: budgets.map(({ from, to, label }) => [
        { name: label, xAxis: +new Date(from) },
        { xAxis: +new Date(to) + DAY },
      ]),
    },
  }));
}

/** A highlight by its hypothesis and its place in the list. */
export interface HighlightRef {
  readonly hypothesis: string;
  /** Of the notes, or with `saying`, of the sources, whose quote lights the chart. */
  readonly index: number;
  readonly saying?: boolean;
  /** Clicked in the retelling: the note's words alone are lit there, not the other notes' words
   *  that answer the same quote. */
  readonly reality?: boolean;
}

/** Whether two refs name the same note or quote. */
export const sameHighlight = (a: HighlightRef | null, b: HighlightRef | null): boolean =>
  !!a && !!b && a.hypothesis === b.hypothesis && a.index === b.index && !a.saying === !b.saying;

/** A highlight with the line its hypothesis is read against and the other lines it draws on. */
export interface LitHighlight {
  readonly highlight: HypothesisHighlight;
  /** The hypothesis the highlight is under. */
  readonly series: HypothesisSeries;
  readonly chart: ChartSeries;
  readonly also: readonly ChartSeries[];
}

/** The lines a lit highlight is read on, the only ones left on while it is lit. */
export const litLines = ({ highlight, chart, also }: LitHighlight): ChartSeries[] => [
  ...(highlight.ownLine === false ? [] : [chart]),
  ...also,
];

/** The highlight `ref` names, with the lines it draws on. */
export function highlightOf(
  charts: readonly ChartSeries[],
  ref: HighlightRef | null,
): LitHighlight | null {
  if (!ref) return null;
  const chart = charts.find(({ hypotheses }) =>
    hypotheses?.some(({ id }) => id === ref.hypothesis),
  );
  const series = chart?.hypotheses?.find(({ id }) => id === ref.hypothesis);
  const source = ref.saying ? series?.hypothesis.sources?.[ref.index] : undefined;
  const highlight: HypothesisHighlight | undefined = ref.saying
    ? source?.highlight && { text: source.quote ?? '', ...source.highlight }
    : series?.hypothesis.highlights?.[ref.index];
  if (!chart || !series || !highlight) return null;
  const also = (highlight.alsoCharts ?? []).flatMap((id) => charts.filter((c) => c.id === id));
  return { highlight, series, chart, also };
}

/** Every line some highlight draws out besides its hypothesis' own, each given its own series. */
const alsoChartIds = (charts: readonly ChartSeries[]): string[] => [
  ...new Set(
    hypothesesOf(charts).flatMap(({ hypothesis }) =>
      (hypothesis.highlights ?? []).flatMap(({ alsoCharts = [] }) => alsoCharts),
    ),
  ),
];

/**
 * The stretches a highlight draws out: on its hypothesis' line and on each of its other lines.
 * One series for every line any highlight may draw on, empty unless lit, so the set of ids stays
 * the same from click to click and a click can fill or empty them without a rebuild. The reference
 * line `picked` names is drawn out.
 */
export function buildHighlightSegments(
  charts: readonly ChartSeries[],
  lit: LitHighlight | null,
  money: MoneyView = DEFAULT_MONEY,
  shape: LineShape = DEFAULT_LINE_SHAPE,
  picked: ReferencePick | null = null,
) {
  const highlight = lit?.highlight ?? null;
  const own = lit?.chart ?? null;
  const pickedIn = (id: string) => (picked?.seriesId === id ? picked.index : null);
  return [
    buildHighlightSegment(own, highlight, money, shape),
    ...buildExtraSegments(own, highlight, money, shape, HIGHLIGHT_SERIES_ID),
    buildReferenceLine(own, highlight, money, OWN_REFERENCE_ID, pickedIn(OWN_REFERENCE_ID)),
    ...alsoChartIds(charts).flatMap((id) => {
      const chart = lit?.also.find((other) => other.id === id) ?? null;
      const referenceId = alsoReferenceId(id);
      return [
        buildHighlightSegment(chart, highlight, money, shape, `${HIGHLIGHT_SERIES_ID}:${id}`),
        ...buildExtraSegments(chart, highlight, money, shape, `${HIGHLIGHT_SERIES_ID}:${id}`),
        buildReferenceLine(chart, highlight, money, referenceId, pickedIn(referenceId)),
      ];
    }),
    {
      ...segmentSeries(lit?.series ?? null, highlight?.claim, money, shape, CLAIM_SERIES_ID),
      /* Above the hollow circle of a claim the line does not bear out. */
      z: 11,
    },
    ...charts.flatMap((chart) =>
      (chart.hypotheses ?? []).flatMap((series) =>
        buildHypothesisSegment(series, chart, money, shape, lit?.series.id === series.id),
      ),
    ),
  ];
}

const CLAIM_SERIES_ID = `hypothesis-highlight:claim`;

/**
 * The stretch a hypothesis draws out on its line while shown, as a lit highlight's: by the
 * hypothesis' legend name, so it comes and goes with it. Emptied while one of its notes is `lit`,
 * so the note's own stretch stands out.
 */
export function buildHypothesisSegment(
  series: HypothesisSeries,
  chart: ChartSeries,
  money: MoneyView = DEFAULT_MONEY,
  shape: LineShape = DEFAULT_LINE_SHAPE,
  lit = false,
) {
  const segment = series.hypothesis.segment;
  if (!segment) return [];
  const highlight = { text: '', segment };
  const drawn = buildHighlightSegment(chart, highlight, money, shape, `${series.id}:segment`);
  return [{ ...drawn, name: series.id, ...(lit ? { data: [] } : {}) }];
}

/** The ids the gantt gives the bars a highlight names, in its order. */
export const highlightBarIds = ({ bars = [] }: HypothesisHighlight): string[] =>
  bars.map(({ row, name, from }) => `${row}|${name}|${from}`);

export const HIGHLIGHT_SERIES_ID = 'hypothesis-highlight';
/* A stretch drawn out, and the note in the FactCheck table that names it: red, as the table's
   `--lit`. */
const HIGHLIGHT_COLOR = '#dc2626';
/* The claim drawn beside its line, and a point of it the line does not bear out. */
const CLAIM_COLOR = '#dc2626';

/**
 * The days a lit highlight marks, across both grids, as a hypothesis' own. Always in the option, with no
 * line when nothing is lit, so a click can fill them without a rebuild.
 */
export function buildHighlightLines(highlight: HypothesisHighlight | null) {
  return verticalLineSeries(
    `${HIGHLIGHT_SERIES_ID}:lines`,
    HIGHLIGHT_SERIES_ID,
    highlight?.verticalLines ?? [],
  );
}

export const SOURCE_LINES_ID = 'card-sources';

/**
 * The days of an open card's sources that ask to be shown on the chart, across both grids, with
 * no label; each is named, for the record, by its medium or, without one, the source's name. Always in the option, with no line when no card
 * is open, so opening one can fill them without a rebuild.
 */
export function buildSourceLines(sources: readonly Source[]) {
  /* Unlabelled: the card next to them says what they are. */
  return verticalLineSeries(
    `${SOURCE_LINES_ID}:lines`,
    SOURCE_LINES_ID,
    sources
      .filter((source) => source.showOnChart && source.date)
      .map((source) => ({ date: source.date!, label: source.media ?? source.name })),
  ).map((series) => ({ ...series, markLine: { ...series.markLine, label: { show: false } } }));
}

/**
 * The stretch of a line a highlight draws out: its readings from the segment's first to its
 * last, over the line in a thick red, in the line's shape. Always in the option, empty with no
 * highlight, so a click can fill it without a rebuild.
 */
export function buildHighlightSegment(
  chart: ChartSeries | null,
  highlight: HypothesisHighlight | null,
  money: MoneyView = DEFAULT_MONEY,
  shape: LineShape = DEFAULT_LINE_SHAPE,
  id = HIGHLIGHT_SERIES_ID,
) {
  return segmentSeries(chart, highlight?.segment, money, shape, id);
}

/** How many further stretches, besides `segment`, a highlight may draw on one line. */
export const MAX_EXTRA_SEGMENTS = 3;

/**
 * A highlight's further stretches on a line, each in its own colour. A fixed number of series,
 * empty unless used, so the ids stay the same from click to click.
 */
export function buildExtraSegments(
  chart: ChartSeries | null,
  highlight: HypothesisHighlight | null,
  money: MoneyView = DEFAULT_MONEY,
  shape: LineShape = DEFAULT_LINE_SHAPE,
  idBase = HIGHLIGHT_SERIES_ID,
) {
  return Array.from({ length: MAX_EXTRA_SEGMENTS }, (_, index) =>
    segmentSeries(chart, highlight?.segments?.[index], money, shape, `${idBase}:extra:${index}`),
  );
}

function segmentSeries(
  chart: ChartSeries | null,
  segment: HypothesisSegment | undefined,
  money: MoneyView,
  shape: LineShape,
  id: string,
) {
  if (!chart || !segment) {
    /* On the line grid's first value axis: an axis of the bars' grid would not do. */
    return {
      id,
      name: HIGHLIGHT_SERIES_ID,
      type: 'line',
      xAxisIndex: 1,
      yAxisIndex: PERCENT_AXIS,
      data: [],
    };
  }
  const convert = displayValue(chart, money);
  const points = chart.data.filter(({ date }) => date >= segment.from && date <= segment.to);
  const bounded: readonly (SegmentPoint | null)[] =
    segment.below === undefined
      ? points
      : partsBelow(points, segment.below, isStepped(chart, shape));
  /* A reading left out leaves a gap, so no line is drawn across it. */
  const drawn = bounded.map((point) =>
    point && !point.opening && segment.except?.includes(point.date) ? null : point,
  );
  const { yAxisIndex, step } = buildLineSeries(
    chart,
    money,
    false,
    HIGHLIGHT_COLOR,
    null,
    shape,
  ) as {
    yAxisIndex: number;
    step?: string;
  };
  return {
    id,
    /* By its line's legend name: switched off in the legend, the line takes it along. */
    name: chart.meta?.planOf ?? chart.id,
    type: 'line',
    xAxisIndex: 1,
    yAxisIndex,
    step: step ?? false,
    z: 10,
    /* Only seen: the line beneath keeps its hover and clicks. */
    silent: true,
    animation: false,
    symbol: 'circle',
    symbolSize: 10,
    itemStyle: { color: segment.color ?? HIGHLIGHT_COLOR },
    lineStyle: {
      color: segment.color ?? HIGHLIGHT_COLOR,
      width: 5,
      opacity: segment.dots ? 0 : 0.85,
    },
    tooltip: { show: false },
    data: drawn.map((point) =>
      point === null
        ? { value: [null, null] }
        : {
            value: [point.date, convert(point.value)],
            ...(point.opening ? { symbol: 'none' } : {}),
          },
    ),
  };
}

type SegmentPoint = { readonly date: string; readonly value: number; readonly opening?: boolean };

/**
 * The parts of a stretch strictly under `below`, runs parted by `null`. A stepped reading holds
 * its value from the reading before it, so each run opens there, unmarked, at its first value. A
 * plain line is cut where it crosses `below`, at the day it would reach it.
 */
export function partsBelow(
  points: readonly ChartPoint[],
  below: number,
  stepped: boolean,
): (SegmentPoint | null)[] {
  const out: (SegmentPoint | null)[] = [];
  const gap = () => {
    if (out.length && out[out.length - 1] !== null) out.push(null);
  };
  if (stepped) {
    points.forEach((point, index) => {
      if (index === 0) return;
      if (point.value >= below) return gap();
      if (!out.length || out[out.length - 1] === null) {
        out.push({ date: points[index - 1].date, value: point.value, opening: true });
      }
      out.push(point);
    });
    return out;
  }
  const crossing = (a: ChartPoint, b: ChartPoint): SegmentPoint => {
    const [from, to] = [Date.parse(a.date), Date.parse(b.date)];
    const at = from + ((below - a.value) / (b.value - a.value)) * (to - from);
    return { date: new Date(at).toISOString().slice(0, 10), value: below, opening: true };
  };
  points.forEach((point, index) => {
    const before = points[index - 1];
    const under = point.value < below;
    if (before && before.value < below !== under) {
      if (under) gap();
      out.push(crossing(before, point));
      if (!under) gap();
    }
    if (under) out.push(point);
  });
  return out;
}

/** What a reference line tells: its two ends in the line's displayed unit, and the note's text. */
export interface ReferenceNote {
  readonly from: ChartPoint;
  readonly to: ChartPoint;
  /** The change from `from` to `to`, its sign always shown. */
  readonly change: string;
  /** The two readings as the chart prints them. A percent keeps its `%`; money goes in `unit`. */
  readonly fromText: string;
  readonly toText: string;
  /** The money each figure is in, in the reader's view and with its space (` млрд. евро`), set
   *  apart so it can be printed smaller; empty for any other line. */
  readonly unit: string;
  readonly text?: string;
}

/** A reference line picked on the chart: by its series and its place among that series' notes. */
export interface ReferencePick {
  readonly seriesId: string;
  readonly index: number;
}

/** The reference lines a highlight draws on `chart`, in order, each over two distinct readings. */
export function referenceNotes(
  chart: ChartSeries | null,
  highlight: HypothesisHighlight | null,
  money: MoneyView = DEFAULT_MONEY,
): ReferenceNote[] {
  if (!chart || !highlight) return [];
  const segment = highlight.segment;
  const convert = displayValue(chart, money);
  /* Percent as the chart prints it; an amount in the reader's currency and magnitude. */
  const percent = chart.unit === 'percent' ? '%' : '';
  const unit = isMoney(chart) ? moneySuffix(money) : '';
  const figure = (value: number) => `${withMinus(oneDecimal.format(value))}${percent}`;
  const reading = (value: number) => `${figure(value)}${unit}`;
  return (highlight.referenceLines ?? [])
    .filter(({ chartId }) => chartId === chart.id)
    .flatMap(({ from = segment?.from, to = segment?.to, text }) => {
      /* Each over its own days, or the segment's when it names none. */
      if (!from || !to) return [];
      const points = chart.data.filter(({ date }) => date >= from && date <= to);
      const first = points[0];
      const last = points.at(-1);
      if (!first || !last || first === last) return [];
      const start = { date: first.date, value: convert(first.value) };
      const end = { date: last.date, value: convert(last.value) };
      return [
        {
          from: start,
          to: end,
          /* In the line's own unit, as its readings are printed. */
          change: `${withMinus(signedChange.format(end.value - start.value))}${percent}`,
          fromText: figure(start.value),
          toText: figure(end.value),
          unit,
          text: text && fillReadings(text, reading, start.value, end.value),
        },
      ];
    });
}

/**
 * A note's text with the line's own readings put in: `{from}` and `{to}` for its two ends and
 * `{change}` for the size of the change, unsigned, as „расте с {change}“ reads. Each in the
 * reader's unit, so an amount follows the currency and magnitude chosen.
 */
function fillReadings(
  text: string,
  reading: (value: number) => string,
  from: number,
  to: number,
): string {
  const values: Readonly<Record<string, number>> = { from, to, change: Math.abs(to - from) };
  return text.replace(/\{(from|to|change)\}/g, (_, name: string) => reading(values[name]));
}

/** The series id of the reference lines a highlight draws on its own line. */
const OWN_REFERENCE_ID = `${HIGHLIGHT_SERIES_ID}:reference`;
const alsoReferenceId = (chartId: string) => `${HIGHLIGHT_SERIES_ID}:${chartId}:reference`;

/** Whether a series is one of a highlight's reference lines. */
export const isReferenceSeries = (seriesId: unknown): seriesId is string =>
  typeof seriesId === 'string' &&
  seriesId.startsWith(`${HIGHLIGHT_SERIES_ID}:`) &&
  seriesId.endsWith(':reference');

/** The note of the reference line `pick` names, while its highlight is lit. */
export function referenceNoteOf(
  lit: LitHighlight | null,
  pick: ReferencePick | null,
  money: MoneyView = DEFAULT_MONEY,
): ReferenceNote | null {
  if (!lit || !pick) return null;
  const chart =
    pick.seriesId === OWN_REFERENCE_ID
      ? lit.chart
      : (lit.also.find(({ id }) => alsoReferenceId(id) === pick.seriesId) ?? null);
  return referenceNotes(chart, lit.highlight, money)[pick.index] ?? null;
}

/** Where a reference line's popover stands, in the chart's pixels: beside one end of the line. */
export interface ReferencePlace {
  /** The point the popover's arrow touches, a gap off the line's end. */
  readonly x: number;
  readonly y: number;
  /** Which side of the line the popover opens on. */
  readonly side: 'left' | 'right';
}

/** The popover's widest and its usual height, for keeping it inside the chart. */
export const REFERENCE_POPOVER_WIDTH_PX = 320;
export const REFERENCE_POPOVER_HEIGHT_PX = 200;
const REFERENCE_POPOVER_GAP_PX = 12;

/**
 * Beside the dashed line, never over it: left of its first end, or right of its last when the
 * line grid has more room there. Held inside the chart, which may then overlap the line.
 */
export function referencePlace(
  [x1, y1]: readonly [number, number],
  [x2, y2]: readonly [number, number],
  grid: { readonly x: number; readonly width: number },
  chart: { readonly width: number; readonly height: number },
): ReferencePlace {
  const side = x1 - grid.x >= grid.x + grid.width - x2 ? 'left' : 'right';
  const width = REFERENCE_POPOVER_WIDTH_PX;
  const half = REFERENCE_POPOVER_HEIGHT_PX / 2;
  const x =
    side === 'left'
      ? Math.max(x1 - REFERENCE_POPOVER_GAP_PX, width)
      : Math.min(x2 + REFERENCE_POPOVER_GAP_PX, chart.width - width);
  const y = Math.min(Math.max(side === 'left' ? y1 : y2, half), chart.height - half);
  return { x, y, side };
}

/**
 * The reference line a highlight draws on a line, in a series of its own: the stretch is silent,
 * and a silent series silences its marks too. Always in the option, empty unless lit. The one at
 * `picked` is drawn out, as its popover is open.
 */
export function buildReferenceLine(
  chart: ChartSeries | null,
  highlight: HypothesisHighlight | null,
  money: MoneyView = DEFAULT_MONEY,
  id = OWN_REFERENCE_ID,
  picked: number | null = null,
) {
  const yAxisIndex = chart
    ? (buildLineSeries(chart, money, false, HIGHLIGHT_COLOR, null) as { yAxisIndex: number })
        .yAxisIndex
    : PERCENT_AXIS;
  return {
    id,
    /* By its line's legend name: switched off in the legend, the line takes it along. */
    name: chart ? (chart.meta?.planOf ?? chart.id) : HIGHLIGHT_SERIES_ID,
    type: 'line',
    xAxisIndex: 1,
    yAxisIndex,
    data: [],
    markLine: referenceLine(referenceNotes(chart, highlight, money), picked),
  };
}

/** A minus sign, not a hyphen, as the chart's tooltips print one. */
const withMinus = (text: string) => text.replace('-', '−');

/** One decimal, as the chart prints readings; the change with its sign always shown. */
const oneDecimal = new Intl.NumberFormat('bg-BG', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const signedChange = new Intl.NumberFormat('bg-BG', {
  signDisplay: 'exceptZero',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/**
 * A dashed line's tooltip: its popover as it opens on a click, so hovering shows what clicking
 * keeps. The popover's styles from timeline-chart.css, inline as ECharts wants.
 */
function referenceTip({ from, to, change, fromText, toText, unit, text }: ReferenceNote): string {
  const unitSmall = (size: number, color: string, weight: number) =>
    unit
      ? `<span style="font-size:${size}px;font-weight:${weight};letter-spacing:0;color:${color}">${unit}</span>`
      : '';
  const end = (date: string, figure: string) =>
    `<div><div style="font-size:12px;color:#6b7280">${shortDate(date)}</div>` +
    `<div style="font-size:16px;font-weight:600;color:#1f2937;font-variant-numeric:tabular-nums">` +
    `${figure}${unitSmall(12, '#6b7280', 400)}</div></div>`;
  const divided = 'margin-top:12px;padding-top:10px;border-top:1px solid #eef0f2';
  return (
    `<div style="box-sizing:border-box;width:320px;padding:14px 16px 16px;white-space:normal;line-height:1.5;color:#0f1115">` +
    `<div style="font-size:11px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:#6b7280">Разлика</div>` +
    `<div style="font-size:26px;font-weight:700;line-height:1.2;letter-spacing:-0.01em;font-variant-numeric:tabular-nums">` +
    `${change}${unitSmall(14, '#4b5563', 500)}</div>` +
    `<div style="display:grid;grid-template-columns:1fr 32px 1fr;align-items:end;${divided}">` +
    end(from.date, fromText) +
    `<div style="font-size:16px;line-height:24px;text-align:center;color:#6b7280">→</div>` +
    end(to.date, toText) +
    `</div>` +
    (text ? `<div style="${divided};font-size:14px;color:#1f2937">${escapeHtml(text)}</div>` : '') +
    `</div>`
  );
}

/** A picked reference line: thicker, over a wide yellow band drawn under it. */
export const PICKED_REFERENCE_STYLE = { color: '#000000', type: 'dashed', width: 4 } as const;
export const PICKED_REFERENCE_BAND_STYLE = {
  color: 'rgba(250, 204, 21, 0.6)',
  type: 'solid',
  width: 12,
  cap: 'round',
} as const;

/**
 * Black dashed lines, each straight from a note's first reading to its last. Hovered, one tells
 * the change between them, and what the note says of it. Each item carries its `refIndex`:
 * ECharts drops a mark whose end lies outside the zoom, which shifts its own `dataIndex`.
 */
function referenceLine(notes: readonly ReferenceNote[], picked: number | null) {
  const mark = ({ from, to }: ReferenceNote, refIndex: number, lineStyle: object | null) => [
    {
      coord: [from.date, from.value],
      refIndex,
      /* The picked one's popover is open: a tooltip beside it would only say it again. */
      ...(lineStyle ? { lineStyle, emphasis: { lineStyle }, tooltip: { show: false } } : {}),
    },
    { coord: [to.date, to.value] },
  ];
  if (!notes.length) return { data: [] };
  return {
    silent: false,
    /* Over every line, the red stretch too. */
    z: 20,
    animation: false,
    symbol: 'none',
    lineStyle: { color: '#000000', type: 'dashed', width: 2 },
    emphasis: { lineStyle: { width: 3 } },
    label: { show: false },
    /* On the mark itself: the series' tooltip does not reach it. */
    tooltip: {
      formatter: ({ data }: { data?: { refIndex?: number } }) => {
        const note = notes[data?.refIndex ?? -1];
        return note ? referenceTip(note) : '';
      },
    },
    data: [
      /* First, so drawn under every dashed line; the same `refIndex`, so a click on it is one on
         its line. */
      ...(picked !== null && notes[picked]
        ? [mark(notes[picked], picked, PICKED_REFERENCE_BAND_STYLE)]
        : []),
      ...notes.map((note, refIndex) =>
        mark(note, refIndex, refIndex === picked ? PICKED_REFERENCE_STYLE : null),
      ),
    ],
  };
}
