import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { PersonAvatar } from '../../persons/person-avatar';
import {
  HighlightRef,
  HypothesisRow,
  QuotePart,
  Saying,
  sameHighlight,
} from './timeline-hypotheses';

/* Above the chart, the FactCheck hypotheses: what each says, who said it and when. A click on a
   row shows its hypothesis on the chart, in place of the one shown before, or hides it;
   `TimelineChart` owns which is shown. */
@Component({
  selector: 'app-hypotheses-table',
  templateUrl: './hypotheses-table.html',
  styleUrl: './hypotheses-table.css',
  imports: [PersonAvatar],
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

  /* What a quote's „Източник“ link stands for: its medium and day, and a video's moment. */
  protected sayingSource({ where, time }: Saying): string {
    return [where, time].filter(Boolean).join(', ');
  }

  protected isActive(hypothesis: string, index: number, saying = false): boolean {
    return sameHighlight(this.activeHighlight(), { hypothesis, index, saying });
  }

  /* A note is lit while it is, or a later note with its trigger. */
  protected isNoteActive(
    hypothesis: string,
    { index, sharedWith = [] }: HypothesisRow['highlights'][number],
  ): boolean {
    return [index, ...sharedWith].some((other) => this.isActive(hypothesis, other));
  }

  /* A trigger's words are lit while its note is, or another note with the same words. */
  protected isPartActive(hypothesis: string, { highlight, sharedWith = [] }: QuotePart): boolean {
    return [highlight!, ...sharedWith].some((index) => this.isActive(hypothesis, index));
  }

  /* A note's trigger clicked in a quote: the note is lit as if it were clicked itself. */
  protected light(hypothesis: string, index: number): void {
    this.highlighted.emit({ hypothesis, index });
  }

  /* A link opens its source: it is not a row click. */
  protected onRowClick(event: MouseEvent, id: string): void {
    if ((event.target as HTMLElement).closest('a')) return;
    this.toggled.emit(id);
  }

  /* Enter or Space on the focused row switches it; on a link inside, Enter follows the link. */
  protected onRowKey(event: Event, id: string): void {
    if (event.target !== event.currentTarget) return;
    event.preventDefault();
    this.toggled.emit(id);
  }
}
