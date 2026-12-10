import { LegendSelection, valueAxisOf } from './timeline-lines';
import {
  Currency,
  DEFAULT_MONEY,
  Magnitude,
  MoneyChoice,
  MoneyView,
  SCALES,
  Scale,
  convertMoney,
  fittingMagnitude,
} from './timeline-money';
import { ChartSeries } from './timeline.model';

/* The lines on the money axis that the legend has on; their plans ride along with them. */
function moneyLinesOn(charts: readonly ChartSeries[], legend: LegendSelection): ChartSeries[] {
  return charts.filter((chart) => valueAxisOf(chart) === 'money' && legend[chart.id] !== false);
}

/**
 * The money the chart draws in. `auto` takes the largest magnitude the lines on read at least 1
 * in, over all their years, so a zoom does not change it. A fixed magnitude holds, except that a
 * line on the money axis alone steps down to the one it fits, when that is smaller: in billions
 * a small institution's budget would read „0“ at every point. It never steps up, so a reader who
 * asked for millions keeps them.
 */
export function moneyInView(
  choice: MoneyChoice,
  charts: readonly ChartSeries[],
  legend: LegendSelection,
): MoneyView {
  const { currency, magnitude } = choice;
  if (magnitude === 'auto') {
    return {
      currency,
      magnitude: fittedMagnitude(currency, moneyLinesOn(charts, legend)) ?? DEFAULT_MONEY.magnitude,
    };
  }
  const cap = largestMagnitude(currency, charts, legend);
  return { currency, magnitude: cap !== null && cap < magnitude ? cap : magnitude };
}

function fittedMagnitude(currency: Currency, lines: readonly ChartSeries[]): Magnitude | null {
  return fittingMagnitude(
    lines
      .flatMap((chart) => [chart, ...(chart.plan ? [chart.plan] : [])])
      .flatMap((chart) =>
        chart.data.map(({ value }) => convertMoney(value, chart.unit, { currency, magnitude: 1 })),
      ),
  );
}

/** The largest magnitude the chart will draw in: the one a lone money line fits, else any. */
export function largestMagnitude(
  currency: Currency,
  charts: readonly ChartSeries[],
  legend: LegendSelection,
): Magnitude | null {
  const lines = moneyLinesOn(charts, legend);
  return lines.length === 1 ? fittedMagnitude(currency, lines) : null;
}

/**
 * The scales on offer, those above `largestMagnitude` disabled: picked, they would step down
 * to it anyway, and a lit button the chart does not draw in would mislead.
 */
export function scaleOptions(
  largest: Magnitude | null,
): readonly { value: Scale; label: string; disabled?: boolean; title?: string }[] {
  return SCALES.map((option) =>
    largest !== null && option.value !== 'auto' && option.value > largest
      ? {
          ...option,
          disabled: true,
          title: `Включената линия не достига 1 ${option.label}. и би се показала като нули`,
        }
      : option,
  );
}

/** Whether two views draw the same: a recomputed one that matches leaves the chart alone. */
export const sameMoney = (a: MoneyView, b: MoneyView): boolean =>
  a.currency === b.currency && a.magnitude === b.magnitude;
