import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { LucideDynamicIcon, LucideLandmark, LucideX, provideLucideIcons } from '@lucide/angular';

import { legendGroups, readOpenGroups, storeOpenGroups } from './legend-groups';
import { LegendSelection, LineSource } from './timeline-lines';
import { ChartSeries } from './timeline.model';

/** A folded heading shows at most this many of its lines' marks, then counts the rest. */
const FOLDED_MARKS = 6;

/** What a row's source icon says, in its tooltip and to a screen reader. */
const SOURCE_LABELS: Readonly<Record<LineSource, string>> = {
  eurostat: 'Източник: Евростат',
  budget: 'Източник: закон за бюджета („Държавен вестник“)',
};

/* Eurostat's icon: twelve points in a ring, as on the European flag. */
const EUROSTAT_STARS = Array.from({ length: 12 }, (_, i) => {
  const angle = (i * Math.PI) / 6;
  return { x: +(7 + 5.4 * Math.sin(angle)).toFixed(2), y: +(7 - 5.4 * Math.cos(angle)).toFixed(2) };
});

/* The line grid's legend, drawn in HTML beside it rather than by ECharts: one
   name to a line, from the top of the chart down, scrolling once the series
   outnumber the lines that fit. The names stand under the headings
   `chart-extras.json` gives them. A first visit opens only the default groups
   (`DEFAULT_OPEN_GROUPS`); a reader opens and folds the rest, and a folded
   heading still shows the marks of its lines that are on. It holds no
   state of the chart — the chart's legend component still owns which series is
   on, and `TimelineChart` switches it through actions. The search narrows this
   list to the names that hold its text, and opens the groups they are in;
   every series keeps its own colour. */
@Component({
  selector: 'app-lines-legend',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './lines-legend.html',
  styleUrl: './lines-legend.css',
  imports: [LucideDynamicIcon],
  providers: [provideLucideIcons(LucideX, LucideLandmark)],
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

  private readonly openGroups = signal(readOpenGroups());
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  private readonly injector = inject(Injector);

  protected readonly groups = computed(() =>
    legendGroups(this.charts(), this.selection(), this.query(), this.openGroups()),
  );

  /** The lines on, listed by the search or not: none leaves nothing to clear. */
  protected readonly shownCount = computed(() => {
    const selection = this.selection();
    return this.charts().filter((chart) => selection[chart.id] !== false).length;
  });

  protected readonly foldedMarks = FOLDED_MARKS;
  protected readonly sourceLabels = SOURCE_LABELS;
  protected readonly eurostatStars = EUROSTAT_STARS;

  /* The heading clicked stays under the pointer. Folding a group near the end of
     a scrolled list shortens it, and the browser pulls the scroll back, which
     would drop the heading and put another row under the next click. The list
     scrolls by as much as the heading moved; where it cannot, room is made
     below the last row for it, and taken back as the reader scrolls up. */
  protected toggleFold(name: string, head: HTMLElement): void {
    const before = head.getBoundingClientRect().top;
    const open = new Set(this.openGroups());
    if (!open.delete(name)) open.add(name);
    this.openGroups.set(open);
    storeOpenGroups(open);
    afterNextRender(
      () => {
        const list = this.list().nativeElement;
        const scroller = this.narrow() ? document.scrollingElement : list;
        if (!scroller) return;
        const target = scroller.scrollTop + head.getBoundingClientRect().top - before;
        if (!this.narrow()) {
          const rows = list.scrollHeight - this.room(list);
          this.setRoom(list, target + list.clientHeight - rows);
        }
        scroller.scrollTop = target;
      },
      { injector: this.injector },
    );
  }

  /** The room made below the rows, in pixels. */
  private room(list: HTMLElement): number {
    return parseFloat(list.style.paddingBottom) || 0;
  }

  /* Only as much room as the view still reaches into: what lies below it goes
     unseen, so nothing on screen moves. */
  protected trimRoom(): void {
    const list = this.list().nativeElement;
    const room = this.room(list);
    if (!room) return;
    const rows = list.scrollHeight - room;
    const needed = list.scrollTop + list.clientHeight - rows;
    if (needed < room) this.setRoom(list, needed);
  }

  private setRoom(list: HTMLElement, px: number): void {
    list.style.paddingBottom = px > 0.5 ? `${Math.ceil(px)}px` : '';
  }

  /** The heading's list, for `aria-controls`: headings are unique, their index is enough. */
  protected listId(index: number): string {
    return `legend-group-${index}`;
  }
}
