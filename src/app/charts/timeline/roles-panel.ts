import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList } from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  ViewEncapsulation,
  afterRenderEffect,
  computed,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { PersonAvatar } from '../../persons/person-avatar';
import { Portrait } from '../../persons/persons';
import { OfficeHolder, normalizeQuery, searchOfficeHolders } from './roles-people';

export interface RoleRow {
  readonly name: string;
  readonly description: string;
}

/** An office-holder the panel's search offers, with the face it shows beside the name. */
export interface PanelPerson extends OfficeHolder {
  readonly portrait: Portrait;
}

/** One row of the search's list: a person, and whether they are picked. */
interface PersonOption {
  readonly person: PanelPerson;
  readonly picked: boolean;
}

/* The list stops here: a longer one is a hint to type more, not something to scroll through. */
const MAX_OPTIONS = 40;

/** A row dragged from one position of the list to another. */
export interface RoleMove {
  readonly from: number;
  readonly to: number;
}

/* The left-edge menu: which rows the chart shows, and in what order. It holds no
   state of its own — `TimelineChart` owns the selection and the order.

   Unencapsulated because its rules cannot be scoped to this view: opening it
   pushes `body` aside, and CDK moves the row being dragged out to `body`. */
@Component({
  selector: 'app-roles-panel',
  imports: [CdkDrag, CdkDragHandle, CdkDropList, PersonAvatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  templateUrl: './roles-panel.html',
  styleUrl: './roles-panel.css',
})
export class RolesPanel {
  readonly rows = input.required<readonly RoleRow[]>();
  readonly selected = input.required<ReadonlySet<string>>();
  readonly open = input.required<boolean>();
  /** The row whose label was clicked on the chart. */
  readonly focused = input<string | null>(null);
  readonly defaultOrder = input.required<boolean>();
  /** Everyone the search can find. */
  readonly people = input<readonly PanelPerson[]>([]);
  /** The office-holders picked, in the order they were picked. */
  readonly picks = input<readonly string[]>([]);

  readonly toggled = output<string>();
  readonly orderReset = output<void>();
  readonly moved = output<RoleMove>();
  readonly closed = output<void>();
  /** A person picked in the search, or let go: their bars are lit on the chart. */
  readonly personToggled = output<string>();
  /** A pick's token pressed: their latest bar is opened on the chart. */
  readonly personOpened = output<string>();

  /* The name search over the office-holders. While the field has focus or text, its list takes
     the place of the institutions list; a pick brings the institutions back. */
  protected readonly query = signal('');
  private readonly queryNorm = computed(() => normalizeQuery(this.query()));
  private readonly searchOpen = signal(false);
  /** The option the arrow keys are on; -1 for none. */
  protected readonly active = signal(-1);
  private readonly matches = computed(() => searchOfficeHolders(this.people(), this.queryNorm()));
  protected readonly options = computed<readonly PersonOption[]>(() => {
    if (!this.query() && !this.searchOpen()) return [];
    const picks = new Set(this.picks());
    return this.matches()
      .slice(0, MAX_OPTIONS)
      .map((person) => ({ person, picked: picks.has(person.name) }));
  });
  protected readonly overflow = computed(() => Math.max(0, this.matches().length - MAX_OPTIONS));
  protected readonly listShown = computed(() => !!this.query() || this.options().length > 0);
  /** The picks as the tokens under the field show them. */
  protected readonly pickedPeople = computed(() => {
    const people = this.people();
    return this.picks().flatMap((name) => people.find((person) => person.name === name) ?? []);
  });
  /* The rows the picked people sat in, painted in the pick colour so the reader sees where they
     served; null with nobody picked. */
  protected readonly related = computed<ReadonlySet<string> | null>(() => {
    const picked = this.pickedPeople();
    return picked.length ? new Set(picked.flatMap((person) => person.institutions)) : null;
  });

  protected readonly noneSelected = computed(() => this.selected().size === 0);

  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');

  constructor() {
    afterRenderEffect(() => {
      const name = this.focused();
      if (!name) return;
      this.list()
        .nativeElement.querySelector(`[data-role="${CSS.escape(name)}"]`)
        ?.scrollIntoView({ block: 'nearest' });
    });
  }

  protected setQuery(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
    this.searchOpen.set(true);
    this.active.set(-1);
  }

  /* On focus, and on a press on the field: after a pick it still has focus, so no focus event comes. */
  protected openSearch(): void {
    this.searchOpen.set(true);
  }

  /* A press in the list keeps focus in the field (its mousedown is held back), so a blur is focus
     going elsewhere: the list shuts and the institutions are back. */
  protected onBlur(event: FocusEvent): void {
    const next = event.relatedTarget as HTMLElement | null;
    if (next?.closest('.roles-person-results')) return;
    this.searchOpen.set(false);
    this.active.set(-1);
  }

  protected clearQuery(): void {
    this.query.set('');
    this.active.set(-1);
  }

  /* A pick is a toggle, so the list is also the way to let go; the text goes, and the institutions
     list is back under the field. */
  protected pick(name: string): void {
    this.personToggled.emit(name);
    this.clearQuery();
    this.searchOpen.set(false);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.searchOpen.set(true);
      const count = this.options().length;
      if (!count) return;
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      const from = this.active();
      const next = from === -1 ? (delta === 1 ? 0 : count - 1) : (from + delta + count) % count;
      this.active.set(next);
      document.getElementById(`roles-person-option-${next}`)?.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (event.key === 'Enter') {
      const options = this.options();
      const active = this.active();
      const target = active >= 0 ? options[active] : options.length === 1 ? options[0] : null;
      if (!target) return;
      event.preventDefault();
      this.pick(target.person.name);
      return;
    }
    /* The text, or the list, go first; the next Escape reaches the page and closes the panel. */
    if (event.key === 'Escape' && this.listShown()) {
      event.stopPropagation();
      if (this.query()) this.clearQuery();
      else this.searchOpen.set(false);
    }
  }

  protected onDrop(event: CdkDragDrop<unknown>): void {
    this.moved.emit({ from: event.previousIndex, to: event.currentIndex });
  }
}
