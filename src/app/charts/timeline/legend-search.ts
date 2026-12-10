import { Component, booleanAttribute, computed, input, model } from '@angular/core';

import { ChartSeries } from './timeline.model';

const tidied = (text: string): string => text.trim().replace(/\s+/g, ' ');
const folded = (text: string): string => tidied(text).toLocaleLowerCase('bg');

/** Whether a name holds every word of the query, in any order. */
export function matchesQuery(name: string, query: string): boolean {
  const haystack = folded(name);
  return folded(query)
    .split(' ')
    .every((word) => haystack.includes(word));
}

/* The field that narrows the legend to the series whose names hold what is typed.
   It lists nothing of its own: the legend shows the rows it finds, and those rows
   switch their lines on and off. The chart's lines stay as the reader set them.
   `TimelineChart` owns the text, which this field edits.

   It stands in the header's toolbar while the legend runs under the chart, and
   heads the legend while it stands beside the chart (`docked`). */
@Component({
  selector: 'app-legend-search',
  templateUrl: './legend-search.html',
  styleUrl: './legend-search.css',
  host: {
    role: 'search',
    '[class.is-miss]': 'miss()',
    '[class.is-docked]': 'docked()',
  },
})
export class LegendSearch {
  readonly charts = input.required<readonly ChartSeries[]>();
  /** In the legend's column, at the right of the chart, rather than in the toolbar. */
  readonly docked = input(false, { transform: booleanAttribute });
  /** What is typed: the legend lists the series whose names hold it. */
  readonly query = model.required<string>();

  private readonly searching = computed(() => tidied(this.query()) !== '');
  private readonly found = computed(
    () => this.charts().filter((chart) => matchesQuery(chart.name, this.query())).length,
  );

  protected readonly miss = computed(() => this.searching() && !this.found());
  protected readonly count = computed(() => {
    if (!this.searching()) return null;
    return this.found() ? `${this.found()} от ${this.charts().length}` : 'няма';
  });

  protected onInput(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected clear(): void {
    this.query.set('');
  }

  /* Escape takes the text away; with none left it goes on to the chart, whose
     Escape shuts its card and panel. */
  protected onEscape(event: Event): void {
    if (!this.query()) return;
    this.clear();
    event.stopPropagation();
  }
}
