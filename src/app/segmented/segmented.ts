import { Component, input, output } from '@angular/core';

export interface SegmentedOption<T> {
  readonly value: T;
  readonly label: string;
  /** Shown, but not to be picked; `title` can say why. */
  readonly disabled?: boolean;
  readonly title?: string;
  /** The button's accessible name, when its label is only a sign. */
  readonly ariaLabel?: string;
}

/* A row of pill buttons, one of them lit. Every click emits its option's value,
   the lit one's too, so a one-option control works as a toggle: the owner
   decides what a click means and holds the value. */
@Component({
  selector: 'app-segmented',
  templateUrl: './segmented.html',
  styleUrl: './segmented.css',
})
export class Segmented<T> {
  readonly options = input.required<readonly SegmentedOption<T>[]>();
  readonly value = input.required<T>();
  readonly label = input<string>();
  readonly labelledBy = input<string>();
  readonly selected = output<T>();
}
