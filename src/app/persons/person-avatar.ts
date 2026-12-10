import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { Portrait } from './persons';

/**
 * A round portrait beside a name the reader can already read, so it is hidden from assistive
 * technology. Without a photo it shows the initials, so a row of names keeps its alignment. The
 * photo's credit is in its tooltip.
 */
@Component({
  selector: 'app-person-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'person-avatar',
    'aria-hidden': 'true',
    '[class.person-avatar--initials]': '!portrait().photo',
    '[attr.title]': 'title()',
  },
  template: `
    @if (portrait().photo; as photo) {
      <img [src]="photo" alt="" loading="lazy" decoding="async" />
    } @else {
      {{ portrait().initials }}
    }
  `,
  styles: `
    :host {
      flex: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: var(--avatar-size, 1.5rem);
      height: var(--avatar-size, 1.5rem);
      overflow: hidden;
      border-radius: 50%;
      background: var(--surface-3);
      box-shadow: 0 0 0 1px rgba(15, 17, 21, 0.12);
      vertical-align: middle;
    }

    /* The portraits are 3:4 with the head high in the frame: the square crop is pulled up, or
       the circle lands on a collar. */
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: center 15%;
    }

    /* The initials grow with the circle they fill. */
    :host(.person-avatar--initials) {
      color: var(--ink-3);
      font-size: max(0.65rem, calc(var(--avatar-size, 1.5rem) * 0.36));
      font-weight: 700;
      letter-spacing: 0.02em;
    }
  `,
})
export class PersonAvatar {
  readonly portrait = input.required<Portrait>();

  protected readonly title = computed(() => {
    const { name, credit } = this.portrait();
    return credit ? `${name}. ${credit}` : null;
  });
}
