import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { HighlightRef, HypothesisRow, sameHighlight } from './timeline-hypotheses';

/* Above the chart, the FactCheck hypotheses: what each says, who said it and when. A click on a
   row switches its line on the chart, as its tick in the FactCheck menu does; `TimelineChart`
   owns which are shown. */
@Component({
  selector: 'app-hypotheses-table',
  templateUrl: './hypotheses-table.html',
  styleUrl: './hypotheses-table.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HypothesesTable {
  readonly rows = input.required<readonly HypothesisRow[]>();
  readonly toggled = output<string>();
  /** The note last clicked, lit until it is let go. */
  readonly activeHighlight = input<HighlightRef | null>(null);
  /** A note clicked: the chart points at what it names. */
  readonly highlighted = output<HighlightRef>();

  /* Under the table, what the black lines on the chart show: only those switched on. */
  protected readonly explained = computed(() =>
    this.rows().filter(
      ({ shown, description, highlights, sayings }) =>
        shown && (description.length || highlights.length || sayings.length),
    ),
  );

  protected isActive(hypothesis: string, index: number, saying = false): boolean {
    return sameHighlight(this.activeHighlight(), { hypothesis, index, saying });
  }

  /* A note's trigger clicked in a quote: the note is lit as if it were clicked itself. */
  protected light(hypothesis: string, index: number): void {
    this.highlighted.emit({ hypothesis, index });
  }

  /* A link opens its source, and the checkbox reports its own change: neither is a row click. */
  protected onRowClick(event: MouseEvent, id: string): void {
    if ((event.target as HTMLElement).closest('a, input')) return;
    this.toggled.emit(id);
  }
}
