import { readFlag, storeFlag } from './role-order';
import { humanDate, shortDate } from './timeline-format';
import {
  DEFAULT_MONEY,
  MAGNITUDES,
  MoneyView,
  convertMoney,
  formatNumber,
  isMoney,
  moneySuffix,
} from './timeline-money';
import { eurostatGuide } from './timeline-eurostat';
import {
  CardContent,
  CardReading,
  ChartExtras,
  ChartPoint,
  ChartSeries,
  HorizontalLine,
  LawCitation,
  ReportCitation,
  Source,
  TimelineEvent,
} from './timeline.model';

/** The value axes of the line grid, in `yAxis` order after the gantt's own. */
export const PERCENT_AXIS = 1;
export const MONEY_AXIS = 2;
export const COEFFICIENT_AXIS = 3;
export const INFLATION_AXIS = 4;
export const MONTHLY_AXIS = 5;

export type ValueAxisName = 'percent' | 'money' | 'coefficient' | 'inflation' | 'monthly';

const AXIS_INDEX: Readonly<Record<ValueAxisName, number>> = {
  percent: PERCENT_AXIS,
  money: MONEY_AXIS,
  coefficient: COEFFICIENT_AXIS,
  inflation: INFLATION_AXIS,
  monthly: MONTHLY_AXIS,
};

/* Set on each line rather than left to ECharts' palette, which also deals to the
   event bands: every event added would recolour all the lines. */
export const LINE_COLORS = [
  '#0ca8df',
  '#d50032',
  '#fb628b',
  '#785db0',
  '#1e6fe0',
  '#d84315',
  '#f0822e',
  '#3fbe95',
  '#6a1b9a',
  '#1a237e',
  '#64dd17',
  '#8a6d3b',
  '#e040fb',
  '#3d5a80',
  '#c0392b',
  '#4e342e',
  '#00796b',
  '#7f8c8d',
  '#5c6bc0',
  '#b8860b',
  '#ad1457',
  '#558b2f',
  '#cddc39',
  '#ff8f00',
  '#37474f',
  '#9575cd',
  '#827717',
  '#0288d1',
  '#f48fb1',
  '#004d40',
  '#e65100',
  '#2e7d32',
  '#ff5252',
  '#6d4c41',
  '#26a69a',
  '#c51162',
  '#b5651d',
  '#5d8aa8',
  '#7b8f2a',
  '#003399',
  '#ab47bc',
  '#00c853',
  '#4a148c',
  '#bf360c',
  '#0097a7',
  '#1515d8',
  '#ffb300',
  '#9e9d24',
  '#3949ab',
  '#d81b60',
  '#00897b',
  '#8d6e63',
  '#43a047',
  '#5e35b1',
  '#f4511e',
  '#546e7a',
  '#6d214f',
  '#2c3e50',
  '#e57373',
  '#9ccc65',
  '#8e44ad',
  '#b7950b',
  '#fdd835',
  '#1de9b6',
  '#880e4f',
  '#283593',
  '#81c784',
  '#a0522d',
  '#00695c',
  '#1565c0',
  '#f57f17',
  '#ee11aa',
  '#005aff',
  '#b496c3',
];

/** The colour of the series at `index` of the chart list, on the chart and in the legend alike. */
export const lineColor = (index: number): string => LINE_COLORS[index % LINE_COLORS.length];

/** Each series with the plan that names it in `meta.planOf`. A plan leaves the list, so it takes no
 *  legend entry and no colour of its own; one whose series is missing stays a series of its own.
 *  It takes its series' axis and whole-year drawing, so the two always stand on one scale. */
export function attachPlans(charts: readonly ChartSeries[]): ChartSeries[] {
  const byId = new Map(charts.map((chart) => [chart.id, chart]));
  const isPlan = (chart: ChartSeries) => !!chart.meta?.planOf && byId.has(chart.meta.planOf);
  const plans = new Map(charts.filter(isPlan).map((plan) => [plan.meta!.planOf!, plan]));
  const drawnLike = (plan: ChartSeries, { meta }: ChartSeries): ChartSeries => {
    const { axis, wholeYear, ...own } = plan.meta ?? {};
    return {
      ...plan,
      meta: {
        ...own,
        ...(meta?.axis ? { axis: meta.axis } : {}),
        ...(meta?.wholeYear ? { wholeYear: true } : {}),
      },
    };
  };
  return charts
    .filter((chart) => !isPlan(chart))
    .map((chart) => {
      const plan = plans.get(chart.id);
      return plan ? { ...chart, plan: drawnLike(plan, chart) } : chart;
    });
}

/** The series with their plans and hypotheses: everything the line grid draws. */
export const withCompanions = (charts: readonly ChartSeries[]): ChartSeries[] =>
  charts.flatMap((chart) => [
    chart,
    ...(chart.plan ? [chart.plan] : []),
    ...(chart.hypotheses ?? []),
  ]);

/** The series a line on the chart draws. A plan's line carries its series' name, which the legend
 *  switches by, so its own id tells the two apart. A hypothesis' line gives the series it is
 *  set against, whose reading is what a click on it asks about. */
export function chartOfLine(
  charts: readonly ChartSeries[],
  seriesName: unknown,
  seriesId: unknown,
): ChartSeries | undefined {
  const chart = charts.find(({ id }) => id === seriesName);
  if (!chart) return charts.find(({ hypotheses }) => hypotheses?.some(({ id }) => id === seriesId));
  return chart.plan && chart.plan.id === seriesId ? chart.plan : chart;
}

/** The colour a series is drawn in: a plan takes its series'. */
export function chartColor(charts: readonly ChartSeries[], chart: ChartSeries): string {
  return lineColor(charts.findIndex((entry) => entry === chart || entry.plan === chart));
}

/** Which series the legend has on, by series id. */
export type LegendSelection = Readonly<Record<string, boolean>>;

/** The series, by id, the legend opens with on. */
export const STARTING_LINES: readonly string[] = ['government-deficit-and-surplus-percent'];

/** The legend before the reader has touched it: a series not named here is on.
 *  Only `STARTING_LINES` open on, and of those not a part of a total. */
export const startingLegend = (charts: readonly ChartSeries[]): LegendSelection =>
  Object.fromEntries(
    charts
      .filter(({ id, meta }) => !STARTING_LINES.includes(id) || meta?.startsOff)
      .map(({ id }) => [id, false]),
  );

/** The legend with one series switched the other way. */
export const toggledLegend = (selection: LegendSelection, id: string): LegendSelection => ({
  ...selection,
  [id]: selection[id] === false,
});

/** The legend with every series on, or every series off. */
export const legendForAll = (charts: readonly ChartSeries[], shown: boolean): LegendSelection =>
  Object.fromEntries(charts.map(({ id }) => [id, shown]));

/** The legend with these series on or off and the others as they were. */
export const legendWith = (
  selection: LegendSelection,
  charts: readonly ChartSeries[],
  shown: boolean,
): LegendSelection => ({
  ...selection,
  ...legendForAll(charts, shown),
});

/** The legend with only these series on, every other of `all` off. */
export const legendOnly = (
  all: readonly ChartSeries[],
  charts: readonly ChartSeries[],
): LegendSelection => ({
  ...legendForAll(all, false),
  ...legendForAll(charts, true),
});

/** The legend the chart draws: the reader's, naming every series, since ECharts
 *  merges a legend update into the last one and would keep a series as it was
 *  that the update leaves out. */
export const drawnLegend = (
  selection: LegendSelection,
  charts: readonly ChartSeries[],
): LegendSelection => Object.fromEntries(charts.map(({ id }) => [id, selection[id] !== false]));

const LABELS_STORAGE_KEY = 'the-budget.lineLabels';
/* The numbers show until the reader turns them off. */
export const readStoredLabels = (): boolean => readFlag(LABELS_STORAGE_KEY, true);
export const storeLabels = (shown: boolean): void => storeFlag(LABELS_STORAGE_KEY, shown);

/** How a whole-year line is drawn: held flat across its year, or straight from point to point. */
export type LineShape = 'step' | 'line';
export const DEFAULT_LINE_SHAPE: LineShape = 'line';

const LINE_SHAPE_STORAGE_KEY = 'the-budget.lineShape';

/* localStorage throws when it is unavailable, and what it holds may predate the
   current values: either way the default stands. */
export function readStoredLineShape(): LineShape {
  try {
    const stored = localStorage.getItem(LINE_SHAPE_STORAGE_KEY);
    return stored === 'step' || stored === 'line' ? stored : DEFAULT_LINE_SHAPE;
  } catch {
    return DEFAULT_LINE_SHAPE;
  }
}

export function storeLineShape(shape: LineShape): void {
  try {
    localStorage.setItem(LINE_SHAPE_STORAGE_KEY, shape);
  } catch {
    /* Not kept; the choice holds until the page is left. */
  }
}

/** Whether a series is drawn as steps: a whole-year figure, unless the reader asked for plain lines. */
export const isStepped = (chart: ChartSeries, shape: LineShape = DEFAULT_LINE_SHAPE): boolean =>
  shape === 'step' && !!chart.meta?.wholeYear;

/* Coarser than the tooltip's: a label has to fit beside its neighbours. Adding
   zero turns the -0 of a small negative into 0, which prints no sign. */
const labelNumber = new Intl.NumberFormat('bg-BG', { maximumFractionDigits: 1 });
const formatLabel = (value: number) => labelNumber.format(Math.round(value * 10) / 10 + 0);

/* A true minus: the hyphen `Intl` prints is a dash's width short of the plus. */
const tooltipNumber = (value: number) => formatNumber(value).replace('-', '−');
const signed = (value: number) => `${value > 0 ? '+' : ''}${tooltipNumber(value)}`;

/* Direction only, on every series: up is ochre and down is blue, since whether
   a rise is good differs by metric, and green or red would say that it is. */
const CHANGE_COLORS = {
  up: { text: '#b45309', band: '#fff4e5' },
  down: { text: '#1d4ed8', band: '#e8efff' },
} as const;

/* A percentage's change is in points, which the relative percent beside it is not. */
const changeSuffix = (chart: ChartSeries, suffix: string) =>
  chart.unit === 'percent' ? ' пр.п.' : suffix;

/** The full name of the institution a line is about, as `charts.json` records it for a budget
 *  line („Министерство на вътрешните работи“ for „Бюджет на МВР“); none for any other line. */
export const institutionName = (chart: ChartSeries): string | undefined =>
  chart.dataset?.selection?.['institution']?.label?.bg;

/** Where a line's figures come from, for the legend's icon: one of the two main sources. */
export type LineSource = 'eurostat' | 'budget';

/* The budget acts, by the dataset codes `budget-chart` gives them: ЗДБРБ, and the acts of
   ЗБНЗОК and ЗБДОО (with the minimum pension the ЗБДОО sets), the other two parts of the
   consolidated budget. A decree (the minimum wage) is not a budget act. */
const BUDGET_DATASET = /^Z(DBRB|BNZOK|BDOO)(_|$)/;

/** The main source of every one of the line's datasets: Eurostat, or the budget acts. A line
 *  from anything else, such as a decree, the Ministry of Finance's statistics or the European
 *  Commission, or from a mix of the two, has none. */
export function lineSource(chart: ChartSeries): LineSource | undefined {
  const sources = chart.sources ?? [];
  if (!sources.length) return undefined;
  if (sources.every(({ name }) => name.en.includes('Eurostat'))) return 'eurostat';
  if (sources.every(({ dataset_id }) => BUDGET_DATASET.test(dataset_id))) return 'budget';
  return undefined;
}

const TOOLTIP_FONT = "font-family:'Sofia Sans',sans-serif;";

function pointTooltip(
  chart: ChartSeries,
  suffix: string,
  marker: string,
  content: ChartPoint,
  perDay: string | null = null,
  perYear: string | null = null,
): string {
  const { date, value, change = 0, change_percent: changePercent = 0 } = content;
  const institution = institutionName(chart);
  /* A currency stands off the amount; a percent sign hugs its number. */
  const unit = suffix.trim()
    ? `<span style="font-size:16px;font-weight:600;color:#475569;margin-left:${suffix.startsWith(' ') ? 4 : 1}px;">${suffix.trim()}</span>`
    : '';
  const direction = change > 0 ? 'up' : change < 0 ? 'down' : null;
  const band = direction
    ? `<div data-change="${direction}" style="display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin-top:11px;padding:8px 14px 10px;background:${CHANGE_COLORS[direction].band};color:${CHANGE_COLORS[direction].text};font-variant-numeric:tabular-nums;">
          <div style="font-weight:700;"><span style="font-size:12px;">${direction === 'up' ? '▲' : '▼'}</span> ${signed(change)}${changeSuffix(chart, suffix)}</div>
          <div style="font-weight:600;white-space:nowrap;">${signed(changePercent)}%</div>
        </div>`
    : '';

  return `<div style="${TOOLTIP_FONT}max-width:420px;min-width:220px;padding:12px 0 ${direction ? 0 : 13}px;white-space:normal;word-wrap:break-word;line-height:1.3;">
      <div style="font-size:16px;font-weight:700;color:#0f1115;padding:0 14px;">${marker}${chart.name}</div>
      ${institution ? `<div data-institution style="font-size:15px;font-weight:500;color:#0f1115;margin-top:3px;padding:0 14px;">${institution}</div>` : ''}
      <div style="display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin-top:8px;padding:0 14px;">
        <div style="font-size:22px;font-weight:800;color:#0f1115;letter-spacing:-0.01em;font-variant-numeric:tabular-nums;">${tooltipNumber(value)}${unit}</div>
        <div style="font-size:15px;color:#0f1115;white-space:nowrap;">${shortDate(date)}</div>
      </div>
      ${perYear ? `<div data-per-year style="font-size:16px;color:#475569;margin-top:4px;padding:0 14px;">за годината <span style="font-weight:700;color:#0f1115;font-variant-numeric:tabular-nums;">${perYear}</span></div>` : ''}
      ${perDay ? `<div data-per-day style="font-size:16px;color:#475569;margin-top:4px;padding:0 14px;">средно <span style="font-weight:700;color:#0f1115;font-variant-numeric:tabular-nums;">${perDay}</span> на ден</div>` : ''}
      ${band}
    </div>`;
}

/* An amount per person a month is read whole: „млрд.“ would turn it into a string of zeros. */
const seriesMoney = (chart: ChartSeries, money: MoneyView): MoneyView =>
  chart.meta?.axis === 'monthly' ? { ...money, magnitude: 1 } : money;

/* A yearly amount drawn as its average a month: see `meta.perMonth`. */
const MONTHS = 12;

/** How a series' stored values are drawn: money in the reader's units, a `perMonth` year as its
 *  twelfth, anything else as published. */
export function displayValue(chart: ChartSeries, money: MoneyView): (value: number) => number {
  const share = chart.meta?.perMonth ? MONTHS : 1;
  return (value) =>
    isMoney(chart) ? convertMoney(value, chart.unit, seriesMoney(chart, money)) / share : value;
}

/** The whole year's amount of a `perMonth` series, which the line draws a month at a time, in the
 *  reader's currency; null for any other series. */
export function perYearAmount(
  chart: ChartSeries,
  point: ChartPoint,
  { currency }: MoneyView,
): string | null {
  if (!chart.meta?.perMonth || !isMoney(chart)) return null;
  const units: MoneyView = { currency, magnitude: 1 };
  return `${formatNumber(convertMoney(point.value, chart.unit, units))}${moneySuffix(units)}`;
}

/** The axis a series is drawn on: its unit's, unless the series asks for one of its own. */
export function valueAxisOf(chart: ChartSeries): ValueAxisName {
  if (chart.meta?.axis) return chart.meta.axis;
  if (isMoney(chart)) return 'money';
  return chart.unit === 'coefficient' ? 'coefficient' : 'percent';
}

/* A coefficient states no unit of its own: its axis names it. */
export const unitSuffix = (chart: ChartSeries, money: MoneyView) =>
  chart.unit === 'percent'
    ? '%'
    : chart.unit === 'coefficient'
      ? ''
      : moneySuffix(seriesMoney(chart, money));

/** Each series with what `chart-extras.json` gives it, by id. */
export function attachChartExtras(
  charts: readonly ChartSeries[],
  extras: readonly ChartExtras[],
): ChartSeries[] {
  const byChart = new Map(extras.map((entry) => [entry.chartId, entry]));
  return charts.map((chart) => {
    const extra = byChart.get(chart.id);
    const links = extra?.eurostatLinks;
    const sources =
      links &&
      chart.sources?.map((source) =>
        links[source.dataset_id] ? { ...source, url: [links[source.dataset_id]] } : source,
      );
    return {
      ...chart,
      horizontalLines: extra?.horizontalLines,
      ...(extra?.group ? { group: extra.group } : {}),
      ...(extra?.fill ? { fill: true } : {}),
      ...(extra?.perDay ? { perDay: true } : {}),
      ...(sources ? { sources } : {}),
    };
  });
}

/** A series picked on the chart, and the point on it, if the click landed on one. */
export interface ChartPick {
  readonly chart: ChartSeries;
  readonly point: ChartPoint | null;
}

/* An annual series can end on a later quarter's reading: only a point closing a
   calendar year speaks for that whole year. */
const closesYear = (chart: ChartSeries, point: ChartPoint) =>
  chart.dataset?.selection?.['freq']?.code === 'A' && point.date.endsWith('-12-31');

/** A reading labelled by its year in an annual series, and by its date otherwise. */
function pointReading(chart: ChartSeries, point: ChartPoint, money: MoneyView): CardReading {
  const value = `${formatNumber(displayValue(chart, money)(point.value))}${unitSuffix(chart, money)}`;
  const date = humanDate(point.date);
  const daily = perDayAmount(chart, point, money);
  const yearly = perYearAmount(chart, point, money);
  return {
    ...(closesYear(chart, point)
      ? {
          label: `${yearly ? 'средно на месец ' : ''}за ${point.date.slice(0, 4)} г. —`,
          value,
          note: date,
        }
      : { label: `към ${date}`, value }),
    ...(daily ? { perDay: daily } : {}),
    ...(yearly ? { perYear: yearly } : {}),
  };
}

const smallAmount = new Intl.NumberFormat('bg-BG', { maximumSignificantDigits: 3 });

const daysInYear = (year: number) =>
  (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365;

/* Rounded as the figure prints, so 999 999,999 reads „1 млн.“ and not „1 000 хил.“. */
const roundedAsPrinted = (value: number) => Math.round(value * 100) / 100;

/**
 * The year's amount spread evenly over its days, in the reader's currency. A day's share is far
 * smaller than the year's, so it takes its own magnitude, whatever the line's: the largest it
 * reads at least 1 in, e.g. „134 хил. евро“ rather than „0,000134 млрд. евро“. A figure under one
 * euro or lev keeps three significant digits rather than rounding to nothing. Null for a series
 * without `perDay`, or one that is not money.
 */
export function perDayAmount(
  chart: ChartSeries,
  point: ChartPoint,
  { currency }: MoneyView,
): string | null {
  if (!chart.perDay || !isMoney(chart)) return null;
  const days = daysInYear(Number(point.date.slice(0, 4)));
  const daily = convertMoney(point.value, chart.unit, { currency, magnitude: 1 }) / days;
  const magnitude =
    MAGNITUDES.find(({ value }) => roundedAsPrinted(Math.abs(daily) / value) >= 1)?.value ?? 1;
  const scaled = daily / magnitude;
  const figure = Math.abs(scaled) < 1 ? smallAmount.format(scaled) : formatNumber(scaled);
  return `${figure}${moneySuffix({ currency, magnitude })}`;
}

/** The file every series on the chart comes from. */
export const CHARTS_URL = 'data/charts.json';

/* One thing measured in two units is one metric, so both series read one description. */
const metricName = (id: string) => id.replace(/-(eur|bgn|percent)$/, '');

/* As the law prints it, with the decimal a budget table always shows. */
const lawAmount = new Intl.NumberFormat('bg-BG', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
/* Except a plain amount per person, which a law prints as it would be paid. */
const lawPlainAmount = new Intl.NumberFormat('bg-BG', { maximumFractionDigits: 2 });
const isThousands = (unit: string) => /^(хил|млн)\./.test(unit);

/* Article, then whichever of paragraph, point and letter the law uses. */
export function lawPlace({ article, paragraph, point, letter }: LawCitation): string {
  return [
    `чл. ${article}`,
    paragraph && `ал. ${paragraph}`,
    point && `т. ${point}`,
    letter && `б. „${letter}“`,
  ]
    .filter(Boolean)
    .join(', ');
}

export const lawPage = ({ page, actPage }: LawCitation['gazette']) =>
  page ? `стр. ${page}` : `актът започва на стр. ${actPage}`;

/** The figure as the law prints it, without its unit. */
export const lawFigure = ({ amount, amountUnit }: LawCitation) =>
  (isThousands(amountUnit) ? lawAmount : lawPlainAmount).format(amount);

/** A law citation in the card's terms: the row and amount as a quote, its place in the law as the locator. */
function lawSource(citation: LawCitation): Source {
  const { title, amountUnit, annex, row, gazette, fileUrl, filePage } = citation;
  const figure = lawFigure(citation);
  return {
    name: title,
    /* `#page` opens the ministry's PDF on the figure, which neither gazette link can do. */
    link: [gazette.actUrl, gazette.issueUrl, `${fileUrl}#page=${filePage}`].filter(
      (url): url is string => !!url,
    ),
    media: 'Държавен вестник',
    date: gazette.date,
    quote: `${row}: ${figure} ${amountUnit} [${annex ?? lawPlace(citation)}; ${gazette.citation}, ${lawPage(gazette)}]`,
  };
}

/* A spreadsheet keeps the figure to the thousandth that its cell shows rounded. */
const reportAmount = new Intl.NumberFormat('bg-BG', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 3,
});

/** A ministry file in the card's terms: the row and amount as a quote, the file's title as the locator,
 *  and the copy kept on the site as a second link. */
function reportSource({
  title,
  publisher,
  date,
  amount,
  amountUnit,
  row,
  scope,
  operation,
  fileUrl,
  copy,
  filePage,
}: ReportCitation): Source {
  const page = fileUrl.toLowerCase().endsWith('.pdf') && filePage ? `#page=${filePage}` : '';
  const sign = operation ? `${operation === 'add' ? '+' : '−'} ` : '';
  return {
    name: title,
    link: [`${fileUrl}${page}`, copy],
    media: publisher,
    date,
    quote: `${sign}${row}: ${reportAmount.format(amount)} ${amountUnit} [${title}]`,
    ...(scope ? { comment: scope } : {}),
  };
}

/** Rows of one file as one citation: the rows with their signs and the total as the quote,
 *  so a sum of a table's rows reads as one source rather than a lead and its context. */
function reportsSource(rows: readonly ReportCitation[]): Source {
  const [first] = rows;
  const total = rows.reduce(
    (sum, { amount, operation }) => sum + (operation === 'subtract' ? -amount : amount),
    0,
  );
  const terms = rows
    .map(({ row, amount, operation }, i) => {
      const term = `${row} (${reportAmount.format(amount)})`;
      if (operation === 'subtract') return `− ${term}`;
      return i ? `+ ${term}` : term;
    })
    .join(' ');
  const scopes = [...new Set(rows.flatMap(({ scope }) => (scope ? [scope] : [])))];
  return {
    ...reportSource(first),
    quote: `${terms} = ${reportAmount.format(total)} ${first.amountUnit} [${first.title}]`,
    ...(scopes.length ? { comment: scopes.join(' ') } : {}),
  };
}

/** A point's rows grouped by the file and sheet they come from, in order. */
function reportsByFile(reports: readonly ReportCitation[]): Source[] {
  const files = new Map<string, ReportCitation[]>();
  for (const report of reports) {
    const key = `${report.fileUrl}|${report.title}`;
    files.set(key, [...(files.get(key) ?? []), report]);
  }
  return [...files.values()].map((rows) =>
    rows.length === 1 ? reportSource(rows[0]) : reportsSource(rows),
  );
}

/** The point's own citations, if it has any. */
function pointSources(point: ChartPoint | null): Source[] | undefined {
  if (point?.sources) return point.sources.map(lawSource);
  if (point?.reports) return reportsByFile(point.reports);
  return point?.report ? [reportSource(point.report)] : undefined;
}

/** A series as the detail card prints it: its name and sources, and the reading of the picked point. */
export function chartCard(
  chart: ChartSeries,
  point: ChartPoint | null = null,
  money: MoneyView = DEFAULT_MONEY,
): CardContent {
  const { id, name, sources } = chart;
  const eurostat = eurostatGuide(chart, point);
  return {
    id: point ? `${id}|${point.date}` : id,
    group: '',
    name,
    metric: metricName(id),
    ...(institutionName(chart) ? { institution: institutionName(chart) } : {}),
    sources:
      pointSources(point) ?? sources?.map((source) => ({ name: source.name.bg, link: source.url })),
    ...(point ? { reading: pointReading(chart, point, money) } : {}),
    ...(eurostat ? { eurostat } : {}),
  };
}

/** The point closest to `time`: a click on the line itself reports no point of its own. */
export function nearestPoint(points: readonly ChartPoint[], time: number): ChartPoint | null {
  const distance = (point: ChartPoint) => Math.abs(+new Date(point.date) - time);
  return points.reduce<ChartPoint | null>(
    (best, point) => (!best || distance(point) < distance(best) ? point : best),
    null,
  );
}

/** The point of the year at `time` on a stepped line, which is the one closing it; the closest otherwise. */
export function pointAtTime(
  chart: ChartSeries,
  time: number,
  shape: LineShape = DEFAULT_LINE_SHAPE,
): ChartPoint | null {
  if (!isStepped(chart, shape)) return nearestPoint(chart.data, time);
  return chart.data.find(({ date }) => +new Date(date) >= time) ?? chart.data.at(-1) ?? null;
}

/* A step needs somewhere to start, so a whole-year line opens on the close of the
   year before its first point, at that point's value. It is drawn and nothing more:
   the reader's points stay `chart.data`. */
export function drawnPoints(
  chart: ChartSeries,
  shape: LineShape = DEFAULT_LINE_SHAPE,
): readonly ChartPoint[] {
  const { data } = chart;
  const [first] = data;
  if (!isStepped(chart, shape) || !first) return data;
  return [
    { ...first, date: `${Number(first.date.slice(0, 4)) - 1}${first.date.slice(4)}` },
    ...data,
  ];
}

/* Filled and larger than the hollow points around it. Silent, so a click on it
   reaches the point beneath and takes the same path as any other. The date stays
   a string: an axis reads one as local midnight, and the point's own value is one. */
export function pointMark(chart: ChartSeries, point: ChartPoint, money: MoneyView, color: string) {
  return {
    silent: true,
    animation: false,
    symbol: 'circle',
    symbolSize: 13,
    label: { show: false },
    itemStyle: {
      color,
      borderColor: '#ffffff',
      borderWidth: 2.5,
      shadowBlur: 6,
      shadowColor: 'rgba(15, 17, 21, 0.45)',
    },
    data: [{ coord: [point.date, displayValue(chart, money)(point.value)] }],
  };
}

/* At the left end, as the room past the now line is too small on a phone, and on
   the line rather than above it: the levels can stand closer together than the
   text is high. The fill hides the line and the bands behind it, but a series is
   drawn over it, so a label has to stay short enough to end before the data. */
const LINE_LABEL_STYLE = {
  show: true,
  position: 'insideStart',
  fontFamily: 'Sofia Sans',
  fontSize: 12,
  color: '#1f2937',
  backgroundColor: '#ffffff',
  padding: [1, 4],
};

/* On the series itself, so the legend switches them with it. Their own tooltip,
   since they carry no point for the series tooltip to read. Hovering a series
   line fades the others, which must not take these along. */
function buildHorizontalLines(
  chart: ChartSeries,
  lines: readonly HorizontalLine[],
  convert: (value: number) => number,
  suffix: string,
) {
  return {
    silent: false,
    /* Behind the series' own line, which it would otherwise cover where they meet. */
    z: 1,
    symbol: 'none',
    animation: false,
    label: { show: false },
    emphasis: { disabled: true },
    blur: { lineStyle: { opacity: 1 } },
    tooltip: {
      formatter: ({ dataIndex }: { dataIndex: number }) => {
        const { value, color } = lines[dataIndex];

        return `<div style="font-family:'Sofia Sans',sans-serif;min-width:160px;border-left:4px solid ${color};padding:10px 14px;">
          <div style="font-size:13px;color:#4b5563;margin-bottom:4px;">${chart.name}</div>
          <div style="font-size:16px;font-weight:700;color:#0f1115;">${formatNumber(convert(value))}${suffix}</div>
        </div>`;
      },
    },
    data: lines.map(({ value, color, width, type = 'solid', label }) => ({
      yAxis: convert(value),
      lineStyle: { color, width, type },
      ...(label ? { label: { ...LINE_LABEL_STYLE, formatter: label } } : {}),
    })),
  };
}

/** How strongly a `fill` series shades its area: light enough to read the lines behind it. */
export const FILL_OPACITY = 0.07;

/* Laws before 2026 are in leva and the debt series is in euro, so everything is
   brought to one denomination: a line mixing the two would misstate the scale. */
export function buildLineSeries(
  chart: ChartSeries,
  money: MoneyView = DEFAULT_MONEY,
  showLabels = false,
  color = LINE_COLORS[0],
  picked: ChartPoint | null = null,
  shape: LineShape = DEFAULT_LINE_SHAPE,
) {
  const stepped = isStepped(chart, shape);
  const convert = displayValue(chart, money);
  const suffix = unitSuffix(chart, money);

  return {
    /* A plan goes by its series' name, so that the legend switches the two together. */
    id: chart.id,
    name: chart.meta?.planOf ?? chart.id,
    type: 'line',
    xAxisIndex: 1,
    yAxisIndex: AXIS_INDEX[valueAxisOf(chart)],
    symbolSize: 5,
    /* A click anywhere along the line counts, not only on its points. */
    triggerEvent: 'line',
    /* The point under the cursor shows its number even with the labels off, and
       grows to 11px: ECharts' own 1.1 is too little to tell it from its neighbours. */
    emphasis: { focus: 'series', scale: 2.2, label: { show: true } },
    label: {
      show: showLabels,
      position: 'top',
      fontFamily: 'Sofia Sans',
      fontSize: 13.5,
      formatter: (params: any) => formatLabel(params.data.content.value),
    },
    /* Lines run close together, and long figures reach their neighbours: what
       would collide is left out, and stays a hover away. */
    labelLayout: { hideOverlap: true },
    itemStyle: { color },
    lineStyle: { color },
    /* ECharts' `auto` origin shades towards zero when the axis spans it, so a deficit
       hangs below the axis and a surplus stands above it. */
    ...(chart.fill ? { areaStyle: { color, opacity: FILL_OPACITY } } : {}),
    ...(chart.horizontalLines?.length
      ? { markLine: buildHorizontalLines(chart, chart.horizontalLines, convert, suffix) }
      : {}),
    ...(picked ? { markPoint: pointMark(chart, picked, money, color) } : {}),
    /* `start`, as a point is dated on the last day of its year: the line rises as
       the year opens and reaches the point flat. */
    ...(stepped ? { step: 'start' } : {}),
    ...chart.meta?.style,
    tooltip: {
      formatter: (params: any) =>
        pointTooltip(
          chart,
          suffix,
          params.marker,
          params.data.content,
          params.data.perDay ?? null,
          params.data.perYear ?? null,
        ),
    },
    /* A point that starts a new measure is preceded by an empty one, which ECharts leaves the line
       open across. It has no `content`, so the pointer and the labels pass over it. */
    data: drawnPoints(chart, shape).flatMap((point, index) => [
      ...(point.breakBefore && index ? [{ value: [point.date, null] }] : []),
      {
        content: {
          date: point.date,
          value: convert(point.value),
          change: point.change ? convert(point.change) : 0,
          change_percent: point.change_percent ?? 0,
        },
        value: [point.date, convert(point.value)],
        ...(chart.perDay ? { perDay: perDayAmount(chart, point, money) } : {}),
        ...(chart.meta?.perMonth ? { perYear: perYearAmount(chart, point, money) } : {}),
        ...(stepped && index === 0 ? { symbol: 'none', label: { show: false } } : {}),
      },
    ]),
  };
}

/**
 * The chart's legend component, never drawn: `LinesLegend` shows the series in
 * HTML beside the grid, and the events have their own menu. It stays because it
 * is what switches a series on and off by name, and what filters the series.
 *
 * @param selected The legend as the reader left it; omitted on the first build,
 *   which opens with every series on.
 * @param events The bands across the grids, switched like the series.
 * @param hiddenEvents What the events menu has off. It owns that state, so this
 *   wins over `selected`.
 */
export function buildLegend(
  charts: readonly ChartSeries[],
  selected: LegendSelection | undefined,
  events: readonly TimelineEvent[] = [],
  hiddenEvents: ReadonlySet<string> = new Set(),
) {
  return {
    show: false,
    data: charts.map((chart) => chart.id),
    selected: {
      ...(selected ?? Object.fromEntries(charts.map((chart) => [chart.id, true]))),
      ...Object.fromEntries(events.map((event) => [event.id, !hiddenEvents.has(event.id)])),
    },
  };
}
