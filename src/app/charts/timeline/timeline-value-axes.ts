import { INITIAL_VIEW_FROM, TimelineZoom } from './timeline-view';
import { DEFAULT_LINE_SHAPE, LegendSelection, LineShape, ValueAxisName, displayValue, drawnPoints, isStepped, valueAxisOf, withCompanions } from './timeline-lines';
import { MoneyView, formatNumber } from './timeline-money';
import { ChartSeries } from './timeline.model';

/* ECharts ranges each value axis on its own, and `alignTicks` matches the axes'
   tick counts, not where their zeros fall: the same level would stand at different
   heights. So all are ranged here: each gets a nice step of its own, and they
   share how many of those steps lie below and above zero. Zero is then one height
   on all of them, and every gridline a round number on each. */

export interface AxisRange {
  readonly min: number;
  readonly max: number;
  readonly interval: number;
}

/** `null` for an axis with no series switched on. */
export interface ValueAxisRanges {
  readonly percent: AxisRange | null;
  readonly money: AxisRange | null;
  readonly coefficient: AxisRange | null;
  readonly inflation: AxisRange | null;
  readonly monthly: AxisRange | null;
}

/** The time span in view, in epoch ms. */
export interface TimeWindow {
  readonly from: number;
  readonly to: number;
}

type Extent = readonly [number, number];

const TARGET_TICKS = 5;
const NICE_STEPS = [1, 2, 5, 10];
/* Spares a value that sits on a step from a further tick over a rounding error. */
const EPSILON = 1e-9;
/* Every value axis stands left of the grid, in the row labels' gutter: the first
   one on at the grid's edge, and each further one on beside the last, outwards in
   this order. An axis switched off gives its place to the next. */
export const VALUE_AXIS_ORDER: readonly ValueAxisName[] = ['percent', 'money', 'coefficient', 'inflation', 'monthly'];

/** Per axis: the room it takes across in px, figures and space, and the unit its top figure carries. */
export interface ValueAxisLayout {
  readonly widths: Readonly<Record<ValueAxisName, number>>;
  readonly units: Readonly<Record<ValueAxisName, string>>;
}

/* The widths that hold when nothing can be measured: the money axis' figures
   vary with the reader's units, the others' stay short. */
export const DEFAULT_AXIS_LAYOUT: ValueAxisLayout = {
  widths: { percent: 52, money: 52, coefficient: 44, inflation: 44, monthly: 52 },
  units: { percent: '', money: '', coefficient: '', inflation: '', monthly: '' },
};

/* Their ranges run below zero only to keep the zeros level: they have no values there. */
const NON_NEGATIVE_AXES: ReadonlySet<ValueAxisName> = new Set(['coefficient', 'monthly']);
/* A tick ECharts lays at min + n × interval may miss the max by a rounding error. */
const TOP_TICK_TOLERANCE = 1e-6;

/** The time span a zoom shows; before the reader zooms, the opening view. */
export function timeWindow(zoom: TimelineZoom | undefined, axis: { readonly min: number; readonly max: number }): TimeWindow {
  if (!zoom) return { from: +new Date(INITIAL_VIEW_FROM), to: axis.max };
  const span = axis.max - axis.min;
  return { from: axis.min + (span * zoom.start) / 100, to: axis.min + (span * zoom.end) / 100 };
}

function niceStep(rough: number): number {
  const power = 10 ** Math.floor(Math.log10(rough));
  return (NICE_STEPS.find((step) => step * power >= rough * (1 - EPSILON)) ?? 10) * power;
}

/* Where a series' line stands at `time`; nothing outside its drawn points, where
   no line is drawn. A stepped line already stands at the next point's value. */
function lineValueAt(chart: ChartSeries, time: number, shape: LineShape): number[] {
  const points = drawnPoints(chart, shape);
  const next = points.findIndex(({ date }) => +new Date(date) > time);
  if (next < 1) return [];
  const before = points[next - 1];
  const after = points[next];
  if (isStepped(chart, shape)) return [after.value];
  const from = +new Date(before.date);
  return [before.value + ((after.value - before.value) * (time - from)) / (+new Date(after.date) - from)];
}

/* Zero is always in: it is what the two axes line up on. So are the horizontal
   lines, which would otherwise fall off a view whose data stops short of them,
   and the line at both edges of the view, where it runs on to points outside. */
function visibleExtent(charts: readonly ChartSeries[], money: MoneyView, window: TimeWindow, shape: LineShape): Extent | null {
  if (charts.length === 0) return null;

  const values = charts.flatMap((chart) => {
    const inView = chart.data.filter(({ date }) => +new Date(date) >= window.from && +new Date(date) <= window.to);
    return [
      ...[...inView, ...(chart.horizontalLines ?? [])].map(({ value }) => value),
      ...lineValueAt(chart, window.from, shape),
      ...lineValueAt(chart, window.to, shape),
    ].map(displayValue(chart, money));
  });

  return [Math.min(0, ...values), Math.max(0, ...values)];
}

function stepsOf([low, high]: Extent) {
  const step = niceStep((high - low) / TARGET_TICKS || 1);
  return { step, below: Math.ceil(-low / step - EPSILON), above: Math.ceil(high / step - EPSILON) };
}

/** Ranges for the value axes, with zero at the same height on all of them. */
export function valueAxisRanges(
  charts: readonly ChartSeries[],
  money: MoneyView,
  legend: LegendSelection | undefined,
  window: TimeWindow,
  shape: LineShape = DEFAULT_LINE_SHAPE
): ValueAxisRanges {
  /* A hypothesis is switched by its own entry, apart from its line, and is off unless it is on. */
  const shown = charts.flatMap((chart) => [
    ...(legend?.[chart.id] !== false ? withCompanions([{ ...chart, hypotheses: undefined }]) : []),
    ...(chart.hypotheses ?? []).filter(({ id }) => legend?.[id] === true),
  ]);
  const stepsFor = (axis: ValueAxisName) => {
    const extent = visibleExtent(shown.filter((chart) => valueAxisOf(chart) === axis), money, window, shape);
    return extent && stepsOf(extent);
  };

  const percentSteps = stepsFor('percent');
  const moneySteps = stepsFor('money');
  const coefficientSteps = stepsFor('coefficient');
  const inflationSteps = stepsFor('inflation');
  const monthlySteps = stepsFor('monthly');
  const all = [percentSteps, moneySteps, coefficientSteps, inflationSteps, monthlySteps];
  const below = Math.max(...all.map((steps) => steps?.below ?? 0));
  const above = Math.max(...all.map((steps) => steps?.above ?? 0));
  const range = (steps: { step: number } | null): AxisRange | null =>
    steps && { min: +(-below * steps.step).toFixed(12), max: +(above * steps.step).toFixed(12), interval: steps.step };

  return {
    percent: range(percentSteps),
    money: range(moneySteps),
    coefficient: range(coefficientSteps),
    inflation: range(inflationSteps),
    monthly: range(monthlySteps),
  };
}

/** An axis as the ranges place it: shown or not, how far out from the grid, and its figures. */
export interface ValueAxisPatch extends Partial<AxisRange> {
  readonly show: boolean;
  readonly offset: number;
  readonly splitLine: { readonly show: boolean };
  readonly axisLabel: { readonly formatter: (value: number) => string };
}

/** An axis' figures: the top one carries the unit, in place of a name over the axis. */
export function valueAxisFormatter(axis: ValueAxisName, unit: string, range: AxisRange | null): (value: number) => string {
  return (value) => {
    if (NON_NEGATIVE_AXES.has(axis) && value < 0) return '';
    const top = range && unit && Math.abs(value - range.max) < range.interval * TOP_TICK_TOLERANCE;
    return top ? `${formatNumber(value)} ${unit}` : formatNumber(value);
  };
}

/* What of the axes follows the ranges. The gridlines hang on the first axis that is on. */
export function valueAxisPatches(ranges: ValueAxisRanges, layout: ValueAxisLayout = DEFAULT_AXIS_LAYOUT): Record<ValueAxisName, ValueAxisPatch> {
  const patches = {} as Record<ValueAxisName, ValueAxisPatch>;
  let offset = 0;
  let gridlines = false;

  for (const axis of VALUE_AXIS_ORDER) {
    const range = ranges[axis];
    const axisLabel = { formatter: valueAxisFormatter(axis, layout.units[axis], range) };
    if (!range) {
      patches[axis] = { show: false, offset, splitLine: { show: false }, axisLabel };
      continue;
    }
    patches[axis] = { ...range, show: true, offset, splitLine: { show: !gridlines }, axisLabel };
    gridlines = true;
    offset += layout.widths[axis];
  }
  return patches;
}

/** How far out from the grid the value axes reach with every one that has a series on. */
export function valueAxesReach(axes: readonly ValueAxisName[], layout: ValueAxisLayout): number {
  const present = VALUE_AXIS_ORDER.filter((axis) => axes.includes(axis));
  const outer = present.at(-1);
  if (!outer) return 0;
  const offset = present.slice(0, -1).reduce((sum, axis) => sum + layout.widths[axis], 0);
  return offset + layout.widths[outer];
}
