import { lawFigure, lawPage, lawPlace } from '../charts/timeline/timeline-lines';
import { Currency, MAGNITUDES, Magnitude, MoneyView, convertMoney, magnitudePrefix } from '../charts/timeline/timeline-money';
import { ChartSeries, LawCitation, TodayData, TodayEntry } from '../charts/timeline/timeline.model';

/** An institution with its figure found: `amount` is in euro for the page's year. */
export interface TodayRow {
  readonly name: string;
  readonly abbr?: string;
  readonly lawShort?: string;
  readonly amount: number;
  /** Never empty. The first is the one the row's short label names. */
  readonly sources: readonly LawCitation[];
  readonly parts: readonly TodayRow[];
}

/** A link out to where a citation can be checked. */
export interface SourceLink {
  readonly label: string;
  readonly href: string;
}

const CURRENCY_MARK: Readonly<Record<Currency, string>> = { EUR: '€', BGN: 'лв.' };

/* `always`, because Bulgarian leaves a four-digit number ungrouped and a column should not.
   The cast is for TypeScript's lib, whose type for this option predates the string values. */
const GROUPED = { useGrouping: 'always' as unknown as boolean };
const wholeNumber = new Intl.NumberFormat('bg-BG', { maximumFractionDigits: 0, ...GROUPED });
const scaledNumber = new Intl.NumberFormat('bg-BG', { minimumFractionDigits: 2, maximumFractionDigits: 2, ...GROUPED });
const trimmedNumber = new Intl.NumberFormat('bg-BG', { maximumFractionDigits: 2, ...GROUPED });

/* Its own key, not the chart's: the chart opens in billions, where most daily amounts here would round away. */
const MAGNITUDE_STORAGE_KEY = 'the-budget.today-magnitude';
const DEFAULT_MAGNITUDE: Magnitude = 1;

/* localStorage throws when it is unavailable, and what it holds may predate the options on offer. */
export function readTodayMagnitude(): Magnitude {
  try {
    const stored = Number(localStorage.getItem(MAGNITUDE_STORAGE_KEY));
    return MAGNITUDES.find(({ value }) => value === stored)?.value ?? DEFAULT_MAGNITUDE;
  } catch {
    return DEFAULT_MAGNITUDE;
  }
}

export function storeTodayMagnitude(magnitude: Magnitude): void {
  try {
    localStorage.setItem(MAGNITUDE_STORAGE_KEY, String(magnitude));
  } catch {
    /* Lost on reload; nothing else depends on it. */
  }
}

function figureOf(entry: TodayEntry, charts: readonly ChartSeries[], year: number): Pick<TodayRow, 'amount' | 'sources'> | null {
  if (!('series' in entry)) return entry.sources.length ? { amount: entry.value, sources: entry.sources } : null;

  const chart = charts.find(({ id }) => id === entry.series);
  const point = chart?.data.find(({ date }) => date === `${year}-12-31`);
  if (!chart || !point?.sources?.length) return null;
  return { amount: convertMoney(point.value, chart.unit, { currency: 'EUR', magnitude: 1 }), sources: point.sources };
}

function toRows(entries: readonly TodayEntry[], charts: readonly ChartSeries[], year: number): TodayRow[] {
  return entries
    .flatMap((entry) => {
      const figure = figureOf(entry, charts, year);
      if (!figure) return [];
      const { name, abbr, lawShort, parts = [] } = entry;
      return [{ name, abbr, lawShort, ...figure, parts: toRows(parts, charts, year) }];
    })
    .sort((a, b) => b.amount - a.amount);
}

/** Largest first. An institution with no figure that year is left out, never shown as zero. */
export function toTodayRows({ year, entries }: TodayData, charts: readonly ChartSeries[]): TodayRow[] {
  return toRows(entries, charts, year);
}

/** What names a row across visits: its position changes whenever the figures do. A part is named within its institution. */
export const rowKey = (row: Pick<TodayRow, 'name'>, parent?: Pick<TodayRow, 'name'>) => (parent ? `${parent.name} / ${row.name}` : row.name);

/** Every key the rows answer to, institutions and parts. */
export const rowKeys = (rows: readonly TodayRow[]): string[] => rows.flatMap((row) => [rowKey(row), ...row.parts.map((part) => rowKey(part, row))]);

/** The institutions only: their parts are already inside them. A part left out comes off its
    institution, and an institution left out takes its parts with it. */
export const todayTotal = (rows: readonly TodayRow[], excluded: ReadonlySet<string> = new Set()) =>
  rows.reduce((sum, row) => {
    if (excluded.has(rowKey(row))) return sum;
    const removed = row.parts.filter((part) => excluded.has(rowKey(part, row)));
    return sum + row.amount - removed.reduce((parts, part) => parts + part.amount, 0);
  }, 0);

/* The rows left out of „Общо“, by key. Those left out, not those kept, so that an institution
   added to the page later is counted until the reader says otherwise. */
const EXCLUDED_STORAGE_KEY = 'the-budget.today-excluded';

export function readTodayExcluded(): ReadonlySet<string> {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(EXCLUDED_STORAGE_KEY) ?? '[]');
    return new Set(Array.isArray(stored) ? stored.filter((key): key is string => typeof key === 'string') : []);
  } catch {
    return new Set();
  }
}

export function storeTodayExcluded(excluded: ReadonlySet<string>): void {
  try {
    if (excluded.size) localStorage.setItem(EXCLUDED_STORAGE_KEY, JSON.stringify([...excluded]));
    else localStorage.removeItem(EXCLUDED_STORAGE_KEY);
  } catch {
    /* Lost on reload; nothing else depends on it. */
  }
}

export const daysInYear = (year: number) => (new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1 ? 366 : 365);

export const perDay = (amount: number, year: number) => amount / daysInYear(year);

export const perMonth = (amount: number) => amount / 12;

/** The length of a row's bar in percent. Parts share the institutions' scale, or the bars could not be compared. */
export const barPercent = (amount: number, largest: number) => (largest > 0 ? (amount / largest) * 100 : 0);

/* Below this a scaled amount would print as 0,00, which would read as nothing at all. */
const SMALLEST_SHOWN = 0.005;

function formatIn(amountEur: number, money: MoneyView, scaled: Intl.NumberFormat): string {
  const value = convertMoney(amountEur, 'EUR', money);
  const tooSmall = value > 0 && value < SMALLEST_SHOWN;
  const figure = money.magnitude === 1 ? wholeNumber.format(value) : tooSmall ? `< ${scaledNumber.format(0.01)}` : scaled.format(value);
  return `${figure} ${magnitudePrefix(money.magnitude)}${CURRENCY_MARK[money.currency]}`;
}

/** A euro amount in the reader's view, naming scale and currency: a cell gets read on its own. */
export const formatAmount = (amountEur: number, money: MoneyView) => formatIn(amountEur, money, scaledNumber);

/** The year's amount, with no zeros after its last digit, so that in thousands it reads as the law prints it: 5 256 677,2. */
export const formatYearAmount = (amountEur: number, money: MoneyView) => formatIn(amountEur, money, trimmedNumber);

/** Where the figure stands, to keep a row on one line. The act is named only when it isn't the one the page's note names. */
export function sourceLabel({ sources, lawShort }: Pick<TodayRow, 'sources' | 'lawShort'>): string {
  const place = lawPlace(sources[0]);
  return lawShort ? `${lawShort}, ${place}` : place;
}

/** Everything needed to find and check the figure, for the row's expanded source. */
export function fullCitation(source: LawCitation): string {
  const { title, gazette, annex, row, column, amountUnit } = source;
  return `${title}, ${gazette.citation}, ${lawPage(gazette)}, ${annex ?? lawPlace(source)}, ред „${row}“, колона „${column}“: ${lawFigure(source)} ${amountUnit}`;
}

const isPdf = (url: string) => /\.pdf($|[?#])/i.test(url);

/* A law's file is often the gazette page itself, and then it isn't a second link.
   `#page` opens a published PDF on the figure, which neither gazette link can do. The copies in public/budget aren't deployed. */
export function sourceLinks({ gazette, fileUrl, filePage }: LawCitation): SourceLink[] {
  const links = [
    ...(gazette.actUrl ? [{ label: 'Акт в ДВ', href: gazette.actUrl }] : []),
    ...(gazette.issueUrl ? [{ label: 'Брой на ДВ', href: gazette.issueUrl }] : []),
  ];
  if (links.some(({ href }) => href === fileUrl)) return links;
  return [...links, isPdf(fileUrl) ? { label: 'PDF на закона', href: `${fileUrl}#page=${filePage}` } : { label: 'Текст на закона', href: fileUrl }];
}
