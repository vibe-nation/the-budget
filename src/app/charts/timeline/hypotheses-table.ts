import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import {
  LucideChartLine,
  LucideDynamicIcon,
  LucidePlay,
  provideLucideIcons,
} from '@lucide/angular';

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
  imports: [PersonAvatar, LucideDynamicIcon],
  providers: [provideLucideIcons(LucidePlay, LucideChartLine)],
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

  /* The title links where it was said: the first saying with a link. */
  protected statementUrl(row: { sayings: readonly Saying[] }): string | null | undefined {
    return row.sayings.find((saying) => saying.url)?.url;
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

  /* A part of the retelling is lit while its note is. It lights along with the note that owns its
     quote's words only when that note is lit from elsewhere than the retelling, so each part of the
     retelling clicked lights itself alone. */
  protected isRealityActive(
    hypothesis: string,
    { highlight, sharedWith = [] }: QuotePart,
  ): boolean {
    const shared = this.activeHighlight()?.reality ? [] : sharedWith;
    return [highlight!, ...shared].some((index) => this.isActive(hypothesis, index));
  }

  /* A note's words clicked in the retelling: the note is lit, and only those words with it. */
  protected lightReality(hypothesis: string, index: number): void {
    this.highlighted.emit({ hypothesis, index, reality: true });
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
