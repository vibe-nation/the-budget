import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HypothesesTable } from './hypotheses-table';
import { Portrait } from '../../persons/persons';
import { HypothesisRow } from './timeline-hypotheses';

const yordanov: Portrait = {
  name: 'Тошко Йорданов',
  photo: 'persons/toshko-yordanov.jpg',
  credit: 'Снимка: Народно събрание, CC BY 2.5 BG',
  initials: 'ТЙ',
};
const borisov: Portrait = { name: 'Бойко Борисов', photo: null, credit: null, initials: 'ББ' };

const rows: HypothesisRow[] = [
  {
    id: 'hypothesis-surplus',
    statement: 'Винаги излишък',
    links: [
      {
        label: '4:23',
        url: 'https://example.org/video?t=263s',
        title: 'Тошко Йорданов, bTV, 4:23',
      },
    ],
    author: 'Тошко Йорданов',
    portraits: [yordanov],
    date: '7 фев 2025',
    shown: true,
    description: ['2010 г. завършва с −3,7% дефицит.', '2016 г. завършва с 0,3% излишък.'],
    reality: [{ text: 'Бяхме на дефицит.', highlight: null }],
    highlights: [
      { index: 0, text: 'Бюджет 2010 завършва на дефицит.', links: [] },
      {
        index: 1,
        text: 'Бюджет 2016 завършва на излишък.',
        links: [
          { label: '10:00', url: 'https://example.org/v?t=600s', title: '10:00\nНякой, Канал 3' },
        ],
      },
    ],
    sayings: [
      {
        author: 'Тошко Йорданов',
        portrait: yordanov,
        text: 'Винаги сме на излишък. Бюджет 2016 завършва на излишък.',
        parts: [
          { text: 'Винаги сме на излишък. ', highlight: null },
          {
            text: 'Бюджет 2016 завършва на излишък.',
            highlight: 1,
            links: [
              {
                label: '10:00',
                url: 'https://example.org/v?t=600s',
                title: '10:00\nНякой, Канал 3',
              },
            ],
          },
        ],
        where: 'bTV, 7 февруари 2025 г.',
        url: 'https://example.org/video?t=263s',
        time: '4:23',
        highlight: null,
      },
      {
        author: 'Бойко Борисов',
        portrait: borisov,
        text: 'Бяхме на излишък.',
        parts: [{ text: 'Бяхме на излишък.', highlight: null }],
        where: 'Канал 3',
        url: null,
        time: null,
        highlight: 2,
      },
    ],
  },
  {
    id: 'hypothesis-bare',
    statement: 'Без източник',
    links: [],
    author: '',
    portraits: [],
    date: '',
    shown: false,
    description: ['2009 г. завършва с −4,4% дефицит.'],
    reality: [],
    highlights: [{ index: 0, text: 'Скрита бележка.', links: [] }],
    sayings: [],
  },
];

describe('HypothesesTable', () => {
  let fixture: ComponentFixture<HypothesesTable>;
  let element: HTMLElement;

  const texts = (selector: string) =>
    [...element.querySelectorAll(selector)].map((cell) => cell.textContent?.trim());

  beforeEach(async () => {
    fixture = TestBed.createComponent(HypothesesTable);
    fixture.componentRef.setInput('rows', rows);
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  it('has no visible heading, its name kept for a screen reader', () => {
    expect(element.querySelector('caption')).toBeNull();
    expect(element.querySelector('table')?.getAttribute('aria-label')).toBe('Хипотези');
  });

  it('has the statement, its author in front, and the date', () => {
    expect(texts('thead th')).toEqual(['Хипотеза', 'Дата']);
    expect(texts('tbody tr:first-child .hypotheses-meta')).toEqual(['7 фев 2025']);
  });

  it('puts the face of who said it before the statement, its credit in the tooltip', () => {
    const avatar = element.querySelector<HTMLElement>(
      'tbody tr:first-child .hypotheses-statement app-person-avatar',
    );
    const img = avatar?.querySelector('img');

    expect(img?.getAttribute('src')).toBe('persons/toshko-yordanov.jpg');
    expect(img?.getAttribute('alt')).toBe('');
    expect(avatar?.getAttribute('aria-hidden')).toBe('true');
    expect(avatar?.title).toBe('Тошко Йорданов. Снимка: Народно събрание, CC BY 2.5 BG');
  });

  it('has no face for a statement nobody is named for', () => {
    expect(element.querySelector('tbody tr:last-child app-person-avatar')).toBeNull();
  });

  it('gives each speaker of a quote their face, or their initials without a photo', () => {
    const faces = [
      ...element.querySelectorAll<HTMLElement>('.hypotheses-saying app-person-avatar'),
    ];

    expect(faces.map((face) => face.querySelector('img')?.getAttribute('src') ?? null)).toEqual([
      'persons/toshko-yordanov.jpg',
      null,
    ]);
    expect(faces[1].textContent?.trim()).toBe('ББ');
    expect(faces[1].classList.contains('person-avatar--initials')).toBe(true);
    expect(faces[1].hasAttribute('title')).toBe(false);
  });

  it('leaves out a missing author and marks a missing date with a dash', () => {
    expect(element.querySelector('tbody tr:last-child .hypotheses-author')).toBeNull();
    expect(texts('tbody tr:last-child .hypotheses-meta')).toEqual(['–']);
  });

  describe('switching', () => {
    let toggled: ReturnType<typeof vi.fn<(id: string) => void>>;
    const row = (index: number) => element.querySelectorAll<HTMLTableRowElement>('tbody tr')[index];

    beforeEach(() => {
      toggled = vi.fn<(id: string) => void>();
      fixture.componentInstance.toggled.subscribe(toggled);
    });

    it('marks the hypothesis switched on, for the eye and for a screen reader, and fades none', () => {
      expect(row(0).classList.contains('is-shown')).toBe(true);
      expect(row(1).classList.contains('is-shown')).toBe(false);
      expect(element.querySelector('.is-off')).toBeNull();
      expect(row(0).getAttribute('aria-current')).toBe('true');
      expect(row(1).hasAttribute('aria-current')).toBe(false);
    });

    it('has no checkbox: the row is the switch', () => {
      expect(element.querySelector('input')).toBeNull();
    });

    it('switches a hypothesis from a click anywhere on its row', () => {
      row(1).querySelector<HTMLElement>('.hypotheses-meta')!.click();

      expect(toggled).toHaveBeenCalledExactlyOnceWith('hypothesis-bare');
    });

    it('switches it from the keyboard, the row taking focus', () => {
      expect(row(0).tabIndex).toBe(0);
      row(0).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      row(1).dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));

      expect(toggled.mock.calls).toEqual([['hypothesis-surplus'], ['hypothesis-bare']]);
    });

    it('closes the open hypothesis from the ✕ beside its title, deselecting it', () => {
      const close = element.querySelectorAll<HTMLButtonElement>('.hypotheses-note-close');

      expect(close.length).toBe(1);
      expect(close[0].getAttribute('aria-label')).toBe('Затвори');
      close[0].click();

      expect(toggled).toHaveBeenCalledExactlyOnceWith('hypothesis-surplus');
    });
  });

  it('explains under the table the black line of each hypothesis switched on, a line a year', () => {
    const notes = element.querySelectorAll('.hypotheses-note');

    expect(notes.length).toBe(1);
    const title = notes[0].querySelector('.hypotheses-note-title');
    expect(title?.textContent?.replace(/\s+/g, ' ').trim()).toBe('Тошко Йорданов: Винаги излишък');
    expect(title?.querySelector('.hypotheses-author')?.textContent).toBe('Тошко Йорданов:');
    expect(
      [...notes[0].querySelectorAll('.hypotheses-note-lines li')].map((li) =>
        li.textContent?.trim(),
      ),
    ).toEqual(['2010 г. завършва с −3,7% дефицит.', '2016 г. завършва с 0,3% излишък.']);
  });

  it('lights a note from its words in the retelling, as from the quote', () => {
    fixture.componentRef.setInput('rows', [
      {
        ...rows[0],
        reality: [
          { text: 'Бяхме на ', highlight: null },
          { text: 'дефицит', highlight: 0 },
        ],
      },
      rows[1],
    ]);
    fixture.detectChanges();
    const emitted: unknown[] = [];
    fixture.componentInstance.highlighted.subscribe((ref) => emitted.push(ref));
    element.querySelector<HTMLElement>('.hypotheses-reality .hypotheses-trigger')!.click();

    expect(emitted).toEqual([{ hypothesis: rows[0].id, index: 0, reality: true }]);
  });

  it('lights a part of the retelling that shares its quote words only from the quote', () => {
    fixture.componentRef.setInput('rows', [
      {
        ...rows[0],
        reality: [
          { text: 'Дългът расте', highlight: 0 },
          { text: ', ', highlight: null },
          { text: 'а като дял не', highlight: 1, sharedWith: [0] },
        ],
      },
      rows[1],
    ]);
    const lit = () =>
      [...element.querySelectorAll('.hypotheses-reality .hypotheses-trigger.is-active')].map(
        (part) => part.textContent,
      );

    fixture.componentRef.setInput('activeHighlight', { hypothesis: rows[0].id, index: 0 });
    fixture.detectChanges();
    expect(lit()).toEqual(['Дългът расте', 'а като дял не']);

    fixture.componentRef.setInput('activeHighlight', {
      hypothesis: rows[0].id,
      index: 0,
      reality: true,
    });
    fixture.detectChanges();
    expect(lit()).toEqual(['Дългът расте']);
  });

  it('retells the quote with what really happened, when the hypothesis has it', () => {
    const reality = element.querySelector('.hypotheses-note .hypotheses-reality');

    expect(reality?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'В действителност: Бяхме на дефицит.',
    );
  });

  it('lists under the statement everyone who said it, each in their own words', () => {
    /* The parts are set apart by their margins, not by spaces. */
    const parts = [...element.querySelectorAll('.hypotheses-saying')].map((li) =>
      [...li.children].map((part) => part.textContent!.trim()),
    );

    /* Each led by the speaker's face: none for a photo, the initials without one. */
    expect(parts).toEqual([
      ['', 'Тошко Йорданов:', 'Винаги сме на излишък. Бюджет 2016 завършва на излишък.'],
      ['ББ', 'Бойко Борисов:', 'Бяхме на излишък.'],
    ]);
  });

  it('links the title where it was said', () => {
    const link = element.querySelector<HTMLAnchorElement>('.hypotheses-note-title a')!;

    expect(link.textContent!.trim()).toBe('Винаги излишък');
    expect(link.href).toBe('https://example.org/video?t=263s');
  });

  it('puts the quotes’ sources after the title, „Източник“ for a link, the medium without one', () => {
    const heading = element.querySelector('.hypotheses-note-heading')!;
    const link = heading.querySelector<HTMLAnchorElement>('a.hypotheses-note-source')!;

    expect(element.querySelector('.hypotheses-saying a:not(.hypotheses-quote-link)')).toBeNull();
    expect(
      [...heading.querySelectorAll('.hypotheses-note-source')].map((source) =>
        source.textContent!.trim(),
      ),
    ).toEqual(['Източник\u00a0↗', 'Канал 3']);
    expect(link.title).toBe('bTV, 7 февруари 2025 г., 4:23');
    expect(link.href).toBe('https://example.org/video?t=263s');
    expect(link.target).toBe('_blank');
  });

  it('reports a quote that lights the chart, clicked, by its source’s place', async () => {
    const highlighted = vi.fn();
    fixture.componentInstance.highlighted.subscribe(highlighted);
    const quote = element.querySelector<HTMLButtonElement>('.hypotheses-saying button')!;
    quote.click();

    expect(element.querySelectorAll('.hypotheses-saying button').length).toBe(1);
    expect(quote.textContent!.trim()).toBe('Бяхме на излишък.');
    expect(highlighted).toHaveBeenCalledExactlyOnceWith({
      hypothesis: 'hypothesis-surplus',
      index: 2,
      saying: true,
    });

    fixture.componentRef.setInput('activeHighlight', {
      hypothesis: 'hypothesis-surplus',
      index: 2,
      saying: true,
    });
    await fixture.whenStable();
    expect(quote.getAttribute('aria-pressed')).toBe('true');
    expect(
      element.querySelector('.hypotheses-highlights button')!.getAttribute('aria-pressed'),
    ).toBe('false');
  });

  describe('triggers in a quote', () => {
    const trigger = () => element.querySelector<HTMLElement>('.hypotheses-trigger')!;

    it('keeps the quote word for word, its trigger marked in it', () => {
      const quote = element.querySelector('.hypotheses-saying q')!;

      expect(quote.textContent).toBe('Винаги сме на излишък. Бюджет 2016 завършва на излишък.');
      expect(quote.querySelector('a')!.href).toBe('https://example.org/v?t=600s');
      expect(quote.querySelector('a')!.getAttribute('aria-label')).toBe('10:00');
      expect(element.querySelectorAll('.hypotheses-trigger').length).toBe(1);
      expect(trigger().textContent).toBe('Бюджет 2016 завършва на излишък.');
      expect(trigger().getAttribute('role')).toBe('button');
    });

    it('lights its note when clicked, or from the keyboard', () => {
      const highlighted = vi.fn();
      fixture.componentInstance.highlighted.subscribe(highlighted);
      const note = { hypothesis: 'hypothesis-surplus', index: 1 };

      trigger().click();
      expect(highlighted).toHaveBeenLastCalledWith(note);

      trigger().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      const space = new KeyboardEvent('keydown', { key: ' ', cancelable: true });
      trigger().dispatchEvent(space);

      expect(highlighted).toHaveBeenCalledTimes(3);
      expect(highlighted).toHaveBeenLastCalledWith(note);
      expect(space.defaultPrevented).toBe(true);
    });

    it('is lit with its note, whichever of the two was clicked', async () => {
      expect(trigger().getAttribute('aria-pressed')).toBe('false');

      fixture.componentRef.setInput('activeHighlight', {
        hypothesis: 'hypothesis-surplus',
        index: 1,
      });
      await fixture.whenStable();

      expect(trigger().getAttribute('aria-pressed')).toBe('true');
      expect(trigger().classList.contains('is-active')).toBe(true);
      const notes = element.querySelectorAll('.hypotheses-highlights button');
      expect(notes[1].getAttribute('aria-pressed')).toBe('true');
    });
  });

  describe('highlights', () => {
    it('links after a note the video moment it cites', () => {
      const notes = element.querySelectorAll('.hypotheses-highlights li');

      expect(notes[0].querySelector('a')).toBeNull();
      const link = notes[1].querySelector('a')!;
      expect(link.getAttribute('href')).toBe('https://example.org/v?t=600s');
      expect(link.textContent!.trim()).toBe('10:00\u00a0↗');
    });

    it('lists the notes of each hypothesis switched on, under its explanation', () => {
      expect(texts('.hypotheses-highlights button')).toEqual([
        'Бюджет 2010 завършва на дефицит.',
        'Бюджет 2016 завършва на излишък.',
      ]);
    });

    it('reports a note clicked, by its hypothesis and place', () => {
      const highlighted = vi.fn();
      fixture.componentInstance.highlighted.subscribe(highlighted);
      element.querySelectorAll<HTMLButtonElement>('.hypotheses-highlights button')[1].click();

      expect(highlighted).toHaveBeenCalledExactlyOnceWith({
        hypothesis: 'hypothesis-surplus',
        index: 1,
      });
    });

    it('lights the note the chart points at', async () => {
      fixture.componentRef.setInput('activeHighlight', {
        hypothesis: 'hypothesis-surplus',
        index: 0,
      });
      await fixture.whenStable();
      const buttons = element.querySelectorAll('.hypotheses-highlights button');

      expect(buttons[0].getAttribute('aria-pressed')).toBe('true');
      expect(buttons[1].getAttribute('aria-pressed')).toBe('false');
    });
  });
});
