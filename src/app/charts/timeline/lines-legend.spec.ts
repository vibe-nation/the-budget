import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { LinesLegend } from './lines-legend';
import { lineColor } from './timeline-lines';
import { ChartSeries } from './timeline.model';

const chart = (id: string, name: string) => ({ id, name }) as ChartSeries;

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
    expect(clear().textContent?.trim()).toBe('Изчисти');
    expect(clear().disabled).toBe(false);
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
});
