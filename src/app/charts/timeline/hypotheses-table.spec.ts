import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HypothesesTable } from './hypotheses-table';
import { HypothesisRow } from './timeline-hypotheses';

const rows: HypothesisRow[] = [
  {
    id: 'hypothesis-surplus',
    statement: 'Винаги излишък',
    links: [
      { label: '4:23', url: 'https://example.org/video?t=263s', title: 'Тошко Йорданов, bTV' },
    ],
    author: 'Тошко Йорданов',
    date: '7 фев 2025',
    shown: true,
    description: ['2010 г. завършва с −3,7% дефицит.', '2016 г. завършва с 0,3% излишък.'],
    highlights: [
      { text: 'Бюджет 2010 завършва на дефицит.', links: [] },
      {
        text: 'Бюджет 2016 завършва на излишък.',
        links: [{ label: '10:00', url: 'https://example.org/v?t=600s', title: 'Някой, Канал 3' }],
      },
    ],
    sayings: [
      {
        author: 'Тошко Йорданов',
        text: 'Винаги сме на излишък. Бюджет 2016 завършва на излишък.',
        parts: [
          { text: 'Винаги сме на излишък. ', highlight: null },
          { text: 'Бюджет 2016 завършва на излишък.', highlight: 1 },
        ],
        where: 'bTV, 7 февруари 2025 г.',
        url: 'https://example.org/video?t=263s',
        time: '4:23',
        highlight: null,
      },
      {
        author: 'Бойко Борисов',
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
    date: '',
    shown: false,
    description: ['2009 г. завършва с −4,4% дефицит.'],
    highlights: [{ text: 'Скрита бележка.', links: [] }],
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

  it('has only the statement, the author and the date', () => {
    expect(texts('thead th')).toEqual(['Хипотеза', 'Автор', 'Дата']);
    expect(texts('tbody tr:first-child .hypotheses-meta')).toEqual([
      'Тошко Йорданов',
      '7 фев 2025',
    ]);
  });

  it('links the video moment right after the statement', () => {
    const statement = element.querySelector('.hypotheses-statement');
    const link = statement?.querySelector<HTMLAnchorElement>('.hypotheses-link');

    expect(statement?.textContent?.replace(/\s+/g, ' ').trim()).toBe('Винаги излишък 4:23 ↗');
    expect(link?.href).toBe('https://example.org/video?t=263s');
    expect(link?.target).toBe('_blank');
  });

  it('marks a missing author and date with a dash', () => {
    expect(texts('tbody tr:last-child .hypotheses-meta')).toEqual(['–', '–']);
  });

  describe('switching', () => {
    let toggled: ReturnType<typeof vi.fn<(id: string) => void>>;
    const row = (index: number) => element.querySelectorAll<HTMLTableRowElement>('tbody tr')[index];

    beforeEach(() => {
      toggled = vi.fn<(id: string) => void>();
      fixture.componentInstance.toggled.subscribe(toggled);
    });

    it('fades a hypothesis switched off and ticks one switched on', () => {
      expect(row(0).classList.contains('is-off')).toBe(false);
      expect(row(1).classList.contains('is-off')).toBe(true);
      expect(row(0).querySelector<HTMLInputElement>('input')!.checked).toBe(true);
      expect(row(1).querySelector<HTMLInputElement>('input')!.checked).toBe(false);
    });

    it('switches a hypothesis from a click anywhere on its row', () => {
      row(1).querySelector<HTMLElement>('.hypotheses-meta')!.click();

      expect(toggled).toHaveBeenCalledExactlyOnceWith('hypothesis-bare');
    });

    it('switches it once from its checkbox', () => {
      row(0).querySelector<HTMLInputElement>('input')!.click();

      expect(toggled).toHaveBeenCalledExactlyOnceWith('hypothesis-surplus');
    });

    it('leaves it as it is when a source link is followed', () => {
      const link = row(0).querySelector<HTMLAnchorElement>('a')!;
      link.addEventListener('click', (event) => event.preventDefault());
      link.click();

      expect(toggled).not.toHaveBeenCalled();
    });
  });

  it('explains under the table the black line of each hypothesis switched on, a line a year', () => {
    const notes = element.querySelectorAll('.hypotheses-note');

    expect(notes.length).toBe(1);
    expect(notes[0].querySelector('.hypotheses-note-title')?.textContent?.trim()).toBe(
      'Винаги излишък',
    );
    expect(
      [...notes[0].querySelectorAll('.hypotheses-note-lines li')].map((li) =>
        li.textContent?.trim(),
      ),
    ).toEqual(['2010 г. завършва с −3,7% дефицит.', '2016 г. завършва с 0,3% излишък.']);
  });

  it('lists under the statement everyone who said it, each in their own words', () => {
    /* The parts are set apart by their margins, not by spaces. */
    const parts = [...element.querySelectorAll('.hypotheses-saying')].map((li) =>
      [...li.children].map((part) => part.textContent!.trim()),
    );

    expect(parts).toEqual([
      [
        'Тошко Йорданов:',
        'Винаги сме на излишък. Бюджет 2016 завършва на излишък.',
        'bTV, 7 февруари 2025 г.',
        '4:23\u00a0↗',
      ],
      ['Бойко Борисов:', 'Бяхме на излишък.', 'Канал 3'],
    ]);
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
