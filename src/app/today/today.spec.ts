import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LawCitation, TodayData } from '../charts/timeline/timeline.model';
import { NavSlot } from '../navigation/nav-slot';
import { Today } from './today';

const source: LawCitation = {
  title: 'Закон за държавния бюджет на Република България за 2026 г.',
  amount: 365,
  amountUnit: 'хил. евро',
  article: 12,
  paragraph: 1,
  row: 'II. РАЗХОДИ',
  column: 'Сума',
  gazette: {
    citation: 'ДВ, бр. 69 от 31.07.2026 г.',
    date: '2026-07-31',
    page: 14,
    actUrl: 'https://dv.example/act',
    issueUrl: null,
  },
  fileUrl: 'https://minfin.example/law.pdf',
  filePage: 14,
};

const data: TodayData = {
  year: 2026,
  entries: [
    { name: 'Министерство на вътрешните работи', abbr: 'МВР', value: 365_000, sources: [source] },
  ],
};

const text = (element: Element | null | undefined) =>
  (element?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('Today', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [Today],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function open(today: TodayData = data): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(Today);
    await fixture.whenStable();
    http.expectOne('data/today.json').flush(today);
    http.expectOne('data/charts.json').flush([]);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the year total, the monthly and daily amounts and a short source', async () => {
    const page = await open();

    expect(text(page.querySelector('h1'))).toBe('Бюджетът през 2026 г.');
    expect([...page.querySelectorAll('thead th')].map(text)).toEqual([
      'Институция',
      'На ден',
      'На месец',
      'За 2026 г.',
      'Източник',
    ]);
    const cells = [...page.querySelectorAll('tbody tr:first-child > *')].map(text);
    expect(cells).toEqual([
      'Министерство на вътрешните работи МВР',
      '1 000 €',
      '30 417 €',
      '365 000 €',
      'чл. 12, ал. 1',
    ]);
  });

  it('draws every row and part to one scale, with no bar for the total', async () => {
    const page = await open({
      year: 2026,
      entries: [
        {
          name: 'Голяма',
          value: 400,
          sources: [source],
          parts: [{ name: 'Част', value: 100, sources: [source] }],
        },
        { name: 'Малка', value: 200, sources: [source] },
      ],
    });

    const lengths = [...page.querySelectorAll<HTMLElement>('tbody .today-bar')].map((bar) =>
      bar.style.getPropertyValue('--today-bar'),
    );
    expect(lengths).toEqual(['100', '25', '50']);
    expect(page.querySelector('tfoot .today-bar')).toBeNull();
  });

  it('hides the bars from assistive technology, as the row states the amount', async () => {
    const page = await open();

    expect(page.querySelector('.today-bar-row')?.getAttribute('aria-hidden')).toBe('true');
    expect(page.querySelector('.today-bar-row td')?.getAttribute('colspan')).toBe(
      String(page.querySelectorAll('thead th').length),
    );
  });

  it('links the law in the line under the title to its act in the gazette', async () => {
    const page = await open();

    expect(text(page.querySelector('.today-lead'))).toBe(
      'Колко получават институциите по закона за държавния бюджет 2026',
    );
    expect(page.querySelector('.today-lead a')?.getAttribute('href')).toBe(
      'https://dv.example/act',
    );
  });

  it('names the law once, in the note under the table', async () => {
    const page = await open();

    expect(text(page.querySelector('.today-note'))).toContain(
      'Закон за държавния бюджет на Република България за 2026 г., ДВ, бр. 69 от 31.07.2026 г. Страниците',
    );
  });

  describe('the full source', () => {
    const toggle = (page: HTMLElement) =>
      page.querySelector<HTMLButtonElement>('.today-source-toggle')!;

    const rowCell = (page: HTMLElement) =>
      page.querySelector<HTMLElement>('tbody tr:first-child .today-num')!;

    async function click(target: HTMLElement): Promise<void> {
      target.click();
      await TestBed.inject(ApplicationRef).whenStable();
    }

    it('stays hidden until asked for', async () => {
      const page = await open();

      expect(toggle(page).getAttribute('aria-expanded')).toBe('false');
      expect(page.querySelector('.today-detail')).toBeNull();
    });

    it('opens under its row across the whole table, with the full citation and links', async () => {
      const page = await open();

      await click(toggle(page));

      const detail = page.querySelector('tbody tr:first-child + .today-bar-row + .today-detail')!;
      expect(text(detail)).toContain(
        'Закон за държавния бюджет на Република България за 2026 г., ДВ, бр. 69 от 31.07.2026 г., стр. 14, чл. 12, ал. 1',
      );
      expect(detail.querySelector('td')?.getAttribute('colspan')).toBe(
        String(page.querySelectorAll('thead th').length),
      );
      expect([...detail.querySelectorAll('a')].map((link) => link.getAttribute('href'))).toEqual([
        'https://dv.example/act',
        'https://minfin.example/law.pdf#page=14',
      ]);
    });

    it('tells assistive technology what it opened', async () => {
      const page = await open();

      await click(toggle(page));

      expect(toggle(page).getAttribute('aria-expanded')).toBe('true');
      expect(toggle(page).getAttribute('aria-controls')).toBe(
        page.querySelector('.today-detail')?.id,
      );
    });

    it('marks its links as leading off the site', async () => {
      const page = await open();

      await click(toggle(page));

      expect(page.querySelector('.today-citation-links a svg')?.getAttribute('aria-hidden')).toBe(
        'true',
      );
    });

    it('closes on a second click', async () => {
      const page = await open();

      await click(toggle(page));
      await click(toggle(page));

      expect(page.querySelector('.today-detail')).toBeNull();
    });

    it('opens only from its button, as a click on the row counts the row in or out', async () => {
      const page = await open();

      await click(rowCell(page));

      expect(page.querySelector('.today-detail')).toBeNull();
    });

    it('opens on a click on the button, which is inside the row, without leaving the row out', async () => {
      const page = await open();

      await click(toggle(page));

      expect(toggle(page).getAttribute('aria-expanded')).toBe('true');
      expect(page.querySelector('.today-left-out')).toBeNull();
    });

    it('stays open on a click inside the citation, so it can be selected', async () => {
      const page = await open();

      await click(toggle(page));
      await click(page.querySelector<HTMLElement>('.today-citations li')!);

      expect(page.querySelector('.today-detail')).not.toBeNull();
    });

    it('stays open when the reader changes the scale', async () => {
      const page = await open();

      await click(toggle(page));
      await click(
        [...toolbar().querySelectorAll('button')].find((candidate) => text(candidate) === 'хил')!,
      );

      expect(page.querySelector('.today-detail')).not.toBeNull();
    });
  });

  function toolbar(): HTMLElement {
    const view = TestBed.inject(NavSlot).content()!.createEmbeddedView({});
    view.detectChanges();
    return view.rootNodes.find((node) => node instanceof HTMLElement) as HTMLElement;
  }

  it('offers the same scales as the chart', async () => {
    await open();

    const groups = [...toolbar().querySelectorAll('[aria-label="Мерна единица"] button')].map(text);
    expect(groups).toEqual(['млрд', 'млн', 'хил', 'единици']);
  });

  it('rescales the amounts and leaves the scale of the chart alone', async () => {
    const page = await open();

    const button = [...toolbar().querySelectorAll('button')].find(
      (candidate) => text(candidate) === 'хил',
    );
    button?.click();
    await TestBed.inject(ApplicationRef).whenStable();

    const cells = [...page.querySelectorAll('tbody tr:first-child > td')].map(text);
    expect(cells.slice(0, 3)).toEqual(['1,00 хил. €', '30,42 хил. €', '365 хил. €']);
    expect(localStorage.getItem('the-budget.money')).toBeNull();
  });

  it('closes the table with the total for the year, per month and per day', async () => {
    const page = await open();

    const cells = [...page.querySelectorAll('tfoot tr > *')].map(text);
    expect(cells).toEqual(['Общо', '1 000 €', '30 417 €', '365 000 €', '']);
  });

  describe('the rows in the total', () => {
    const judiciary: TodayData = {
      year: 2026,
      entries: [
        { name: 'МВР', value: 3650, sources: [source] },
        {
          name: 'Съдебна власт',
          value: 1095,
          sources: [source],
          parts: [
            { name: 'Съдилища', value: 730, sources: [source] },
            { name: 'Прокуратура', value: 365, sources: [source] },
          ],
        },
      ],
    };

    const box = (page: HTMLElement, name: string) =>
      [...page.querySelectorAll<HTMLElement>('tbody .today-row')]
        .find((row) => text(row.querySelector('th')) === name)!
        .querySelector<HTMLInputElement>('.today-include')!;
    const allBox = (page: HTMLElement) =>
      page.querySelector<HTMLInputElement>('thead .today-include')!;
    const footer = (page: HTMLElement) => [...page.querySelectorAll('tfoot tr > *')].map(text);

    async function click(target: HTMLElement): Promise<void> {
      target.click();
      await TestBed.inject(ApplicationRef).whenStable();
    }

    it('counts every row at first', async () => {
      const page = await open(judiciary);

      expect(
        [...page.querySelectorAll<HTMLInputElement>('tbody .today-include')].map(
          (input) => input.checked,
        ),
      ).toEqual([true, true, true, true]);
      expect(allBox(page).checked).toBe(true);
      expect(footer(page)[0]).toBe('Общо');
      expect(footer(page)[3]).toBe('4 745 €');
    });

    it('leaves an institution out of the total, but not out of the table', async () => {
      const page = await open(judiciary);

      await click(box(page, 'МВР'));

      expect(footer(page)).toEqual(['Общо за отметнатите', '3 €', '91 €', '1 095 €', '']);
      expect(page.querySelector('.today-left-out th')?.textContent).toContain('МВР');
      expect(allBox(page).indeterminate).toBe(true);
    });

    it('takes a part left out off its institution', async () => {
      const page = await open(judiciary);

      await click(box(page, 'Прокуратура'));

      expect(footer(page)[3]).toBe('4 380 €');
    });

    it('takes the parts away with their institution and locks their boxes', async () => {
      const page = await open(judiciary);

      await click(box(page, 'Съдебна власт'));

      expect(footer(page)[3]).toBe('3 650 €');
      expect(box(page, 'Съдилища').disabled).toBe(true);
      expect(page.querySelectorAll('tbody .today-row.today-left-out').length).toBe(3);
    });

    const row = (page: HTMLElement, name: string) =>
      [...page.querySelectorAll<HTMLElement>('tbody .today-row')].find(
        (candidate) => text(candidate.querySelector('th')) === name,
      )!;

    it('leaves a row out and back in on a click anywhere in it', async () => {
      const page = await open(judiciary);

      await click(row(page, 'МВР').querySelector<HTMLElement>('.today-num')!);
      expect(box(page, 'МВР').checked).toBe(false);
      expect(footer(page)[3]).toBe('1 095 €');

      await click(row(page, 'МВР').querySelector<HTMLElement>('.today-name')!);
      expect(box(page, 'МВР').checked).toBe(true);
      expect(footer(page)[3]).toBe('4 745 €');
    });

    it('toggles once for a click on the box, which is inside the row', async () => {
      const page = await open(judiciary);

      await click(box(page, 'МВР'));

      expect(box(page, 'МВР').checked).toBe(false);
      expect(footer(page)[3]).toBe('1 095 €');
    });

    it('leaves a part alone on a click on its row while its institution is out', async () => {
      const page = await open(judiciary);

      await click(box(page, 'Съдебна власт'));
      await click(row(page, 'Съдилища').querySelector<HTMLElement>('.today-num')!);
      await click(box(page, 'Съдебна власт'));

      expect(box(page, 'Съдилища').checked).toBe(true);
      expect(footer(page)[3]).toBe('4 745 €');
    });

    it('leaves the row alone when the click ends a text selection', async () => {
      const page = await open(judiciary);
      const selection = vi
        .spyOn(window, 'getSelection')
        .mockReturnValue({ isCollapsed: false } as Selection);

      await click(row(page, 'МВР').querySelector<HTMLElement>('.today-num')!);
      selection.mockRestore();

      expect(box(page, 'МВР').checked).toBe(true);
    });

    it('opens no source on a click on the box', async () => {
      const page = await open(judiciary);

      await click(box(page, 'МВР'));

      expect(page.querySelector('.today-detail')).toBeNull();
    });

    it('names each box for assistive technology', async () => {
      const page = await open(judiciary);

      expect(box(page, 'МВР').getAttribute('aria-label')).toBe('Включи в „Общо“: МВР');
    });

    it('leaves out every institution and brings them all back from the header', async () => {
      const page = await open(judiciary);

      await click(allBox(page));
      expect(footer(page)[3]).toBe('0 €');
      expect(allBox(page).checked).toBe(false);

      await click(allBox(page));
      expect(footer(page)[3]).toBe('4 745 €');
      expect(box(page, 'Прокуратура').checked).toBe(true);
    });

    it('brings back every row from the header when only some are left out', async () => {
      const page = await open(judiciary);

      await click(box(page, 'Прокуратура'));
      await click(allBox(page));

      expect(footer(page)[3]).toBe('4 745 €');
      expect(allBox(page).checked).toBe(true);
    });

    it('remembers the rows left out on the next visit', async () => {
      const first = await open(judiciary);
      await click(box(first, 'Прокуратура'));

      const page = await open(judiciary);

      expect(box(page, 'Прокуратура').checked).toBe(false);
      expect(footer(page)[3]).toBe('4 380 €');
    });

    it('counts every row of this year when a stored row is not in it', async () => {
      localStorage.setItem('the-budget.today-excluded', JSON.stringify(['Закрита агенция']));

      const page = await open(judiciary);

      expect(allBox(page).checked).toBe(true);
      expect(footer(page)[0]).toBe('Общо');
    });
  });

  it('opens the note under the table by saying that only some institutions are in it', async () => {
    const page = await open();

    expect(text(page.querySelector('.today-note'))).toMatch(
      /^В таблицата са включени само част от институциите\. Източник/,
    );
  });

  it('says that money added during the year is not in the figures', async () => {
    const page = await open();

    expect(text(page.querySelector('.today-note'))).toContain(
      'Допълнителните средства, отпуснати през годината с постановления на Министерския съвет, не са включени.',
    );
  });

  it('puts the currency switch in the header and clears it on leaving', async () => {
    const fixture = TestBed.createComponent(Today);
    await fixture.whenStable();
    http.expectOne('data/today.json').flush(data);
    http.expectOne('data/charts.json').flush([]);
    await fixture.whenStable();
    const slot = TestBed.inject(NavSlot);

    expect(slot.content()).not.toBeNull();
    fixture.destroy();
    await fixture.whenStable();
    expect(slot.content()).toBeNull();
  });

  it('reports a failed load instead of an empty table', async () => {
    const fixture = TestBed.createComponent(Today);
    await fixture.whenStable();
    http.expectOne('data/today.json').flush('', { status: 404, statusText: 'Not Found' });
    http.expectOne('data/charts.json');
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;

    expect(text(page.querySelector('[role="alert"]'))).toContain('404');
    expect(page.querySelector('table')).toBeNull();
  });
});
