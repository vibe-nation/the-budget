import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { LinesLegend } from './lines-legend';
import { lineColor } from './timeline-lines';
import { ChartSeries } from './timeline.model';

const chart = (id: string, name: string, group?: string) => ({ id, name, group }) as ChartSeries;

describe('LinesLegend', () => {
  let fixture: ComponentFixture<LinesLegend>;
  let element: HTMLElement;

  const names = () => [...element.querySelectorAll('.legend-name')].map((name) => name.textContent);
  const rows = () => [...element.querySelectorAll<HTMLElement>('.legend-row')];
  const clear = () => element.querySelector<HTMLButtonElement>('.legend-clear')!;
  const search = async (query: string) => {
    fixture.componentRef.setInput('query', query);
    await fixture.whenStable();
  };

  beforeEach(async () => {
    fixture = TestBed.createComponent(LinesLegend);
    fixture.componentRef.setInput('charts', [
      chart('debt', 'Държавен дълг'),
      chart('mvr', 'Бюджет на МВР'),
      chart('courts', 'Бюджет на съдилищата'),
    ]);
    fixture.componentRef.setInput('selection', { courts: false });
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  it("shows the full name of a row's institution in its tooltip", async () => {
    fixture.componentRef.setInput('charts', [
      chart('debt', 'Държавен дълг'),
      {
        ...chart('mvr', 'Бюджет на МВР'),
        dataset: {
          selection: {
            institution: {
              code: 'MVR',
              label: { en: 'Ministry of Interior', bg: 'Министерство на вътрешните работи' },
            },
          },
        },
      } as ChartSeries,
    ]);
    await fixture.whenStable();
    const [debt, mvr] = rows();
    expect(mvr.dataset['tip']).toBe('Министерство на вътрешните работи');
    expect(mvr.getAttribute('aria-description')).toBe('Министерство на вътрешните работи');
    expect(debt.dataset['tip']).toBeUndefined();
    expect(debt.title).toBe('Скрий от графиката');
  });

  it('lists every series with nothing searched', () => {
    expect(names().length).toBe(3);
  });

  it('lists only the series whose names hold the search, in their own order', async () => {
    await search('бюджет');
    expect(names()).toEqual(['Бюджет на МВР', 'Бюджет на съдилищата']);
  });

  it('says so when the search finds nothing', async () => {
    await search('няма такова');
    expect(names()).toEqual([]);
    expect(element.querySelector('.legend-empty')).not.toBeNull();
  });

  it('keeps each series in its own colour while the list is narrowed', async () => {
    await search('съдилища');
    expect(rows()[0].style.getPropertyValue('--mark')).toBe(lineColor(2));
  });

  it('has no head of its own', () => {
    expect(element.querySelector('.legend-head, .legend-title, .legend-action')).toBeNull();
  });

  it('offers to clear while a line is on, even one the search leaves out', async () => {
    await search('съдилища');
    expect(clear().disabled).toBe(false);
  });

  it('shows the clear button as an icon, named and explained by its tooltip', () => {
    expect(clear().textContent?.trim()).toBe('');
    expect(clear().querySelector('svg')).not.toBeNull();
    expect(clear().getAttribute('aria-label')).toBe('Скрий всички линии от графиката');
    expect(clear().dataset['tip']).toBe('Скрий всички линии от графиката');
  });

  it('asks to clear every line from its button', () => {
    let cleared = 0;
    fixture.componentInstance.cleared.subscribe(() => cleared++);
    clear().click();
    expect(cleared).toBe(1);
  });

  it('greys the clear button out with every line off', async () => {
    fixture.componentRef.setInput('selection', { debt: false, mvr: false, courts: false });
    await fixture.whenStable();
    expect(clear().disabled).toBe(true);
  });

  describe('with groups', () => {
    const heads = () =>
      [...element.querySelectorAll('.group-name')].map((name) => name.textContent?.trim());
    const fold = (index: number) =>
      element.querySelectorAll<HTMLButtonElement>('.group-fold')[index];

    beforeEach(async () => {
      localStorage.clear();
      fixture = TestBed.createComponent(LinesLegend);
      fixture.componentRef.setInput('charts', [
        chart('debt', 'Държавен дълг', 'Държавни показатели'),
        chart('mvr', 'Бюджет на МВР', 'Бюджети на институции'),
        chart('courts', 'Бюджет на съдилищата', 'Бюджети на институции'),
      ]);
      fixture.componentRef.setInput('selection', { courts: false });
      element = fixture.nativeElement;
      await fixture.whenStable();
    });

    afterEach(() => localStorage.clear());

    it('heads each group with its name', () => {
      expect(heads()).toEqual(['Държавни показатели', 'Бюджети на институции']);
    });

    it('opens only Държавни показатели on a first visit', () => {
      expect(fold(0).getAttribute('aria-expanded')).toBe('true');
      expect(fold(1).getAttribute('aria-expanded')).toBe('false');
      expect(names()).toEqual(['Държавен дълг']);
    });

    it('keeps the marks of the lines that are on beside a folded group', () => {
      const marks = [...element.querySelectorAll<HTMLElement>('.group-mark')];
      expect(marks.map((mark) => mark.style.getPropertyValue('--mark'))).toEqual([lineColor(1)]);
    });

    it('opens a folded group, and folds it again', async () => {
      fold(1).click();
      await fixture.whenStable();
      expect(fold(1).getAttribute('aria-expanded')).toBe('true');
      expect(names()).toEqual(['Държавен дълг', 'Бюджет на МВР', 'Бюджет на съдилищата']);
      fold(1).click();
      await fixture.whenStable();
      expect(names()).toEqual(['Държавен дълг']);
    });

    it('remembers the groups open', async () => {
      fold(0).click();
      fold(1).click();
      await fixture.whenStable();
      expect(JSON.parse(localStorage.getItem('the-budget.legendOpen')!)).toEqual([
        'Бюджети на институции',
      ]);
    });

    it('opens a folded group to a search, and keeps the fold still meanwhile', async () => {
      await search('съдилища');
      expect(names()).toEqual(['Бюджет на съдилищата']);
      expect(fold(0).disabled).toBe(true);
    });

    it('offers no switch for a whole group', () => {
      expect(element.querySelector('.group-switch')).toBeNull();
    });
  });
});
