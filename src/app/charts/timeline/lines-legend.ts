import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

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

/* The line grid's legend, drawn in HTML beside it rather than by ECharts: one
   name to a line, from the top of the chart down, scrolling once the series
   outnumber the lines that fit. It holds no state — the chart's legend
   component still owns which series is on, and `TimelineChart` switches it
   through actions. The search narrows this list to the names that hold its
   text; every series keeps its own colour. */
@Component({
  selector: 'app-lines-legend',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './lines-legend.html',
  styleUrl: './lines-legend.css',
  host: { '[class.is-narrow]': 'narrow()' },
})
export class LinesLegend {
  readonly charts = input.required<readonly ChartSeries[]>();
  readonly selection = input.required<LegendSelection>();
  /** The search's text: only the series whose names hold it are listed. */
  readonly query = input('');
  /** Under the chart instead of beside it. */
  readonly narrow = input(false);

  readonly toggled = output<string>();
  /** The row under the pointer, or `null` once it has left. */
  readonly hovered = output<string | null>();
  /** Every line switched off. */
  readonly cleared = output<void>();

  protected readonly rows = computed<readonly LegendRow[]>(() => {
    const selection = this.selection();
    return this.charts()
      .map((chart, index) => ({
        id: chart.id,
        name: chart.name,
        color: lineColor(index),
        shown: selection[chart.id] !== false,
      }))
      .filter((row) => matchesQuery(row.name, this.query()));
  });

  /** The lines on, listed by the search or not: none leaves nothing to clear. */
  protected readonly shownCount = computed(() => {
    const selection = this.selection();
    return this.charts().filter((chart) => selection[chart.id] !== false).length;
  });
}
