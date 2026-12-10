import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { LegendSearch, matchesQuery } from './legend-search';
import { ChartSeries } from './timeline.model';

describe('matchesQuery', () => {
  it('matches a part of the name in either case', () => {
    expect(matchesQuery('Бюджет на МВР', 'мвр')).toBe(true);
    expect(matchesQuery('Бюджет на МВР', 'БЮДЖ')).toBe(true);
    expect(matchesQuery('Бюджет на МВР', 'дълг')).toBe(false);
  });

  it('wants every word, in any order', () => {
    expect(matchesQuery('Бюджет на съдебната власт', 'власт бюджет')).toBe(true);
    expect(matchesQuery('Бюджет на съдебната власт', 'власт дълг')).toBe(false);
  });

  it('lets every name through when there is nothing to look for', () => {
    expect(matchesQuery('Държавен дълг', '')).toBe(true);
    expect(matchesQuery('Държавен дълг', '   ')).toBe(true);
  });
});

describe('LegendSearch', () => {
  const charts = [
    { id: 'debt', name: 'Държавен дълг' },
    { id: 'mvr', name: 'Бюджет на МВР' },
    { id: 'courts', name: 'Бюджет на съдилищата' },
  ] as ChartSeries[];

  let fixture: ComponentFixture<LegendSearch>;
  let element: HTMLElement;

  const field = () => element.querySelector<HTMLInputElement>('input')!;
  const clearButton = () => element.querySelector<HTMLButtonElement>('.search-clear');
  const count = () => element.querySelector('.search-count')?.textContent?.trim();
  const query = () => fixture.componentInstance.query();
  const settle = () => fixture.whenStable();
  const type = async (text: string) => {
    field().value = text;
    field().dispatchEvent(new Event('input'));
    await settle();
  };
  const escape = async () => {
    field().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await settle();
  };

  beforeEach(async () => {
    fixture = TestBed.createComponent(LegendSearch);
    fixture.componentRef.setInput('charts', charts);
    fixture.componentRef.setInput('query', '');
    element = fixture.nativeElement;
    document.body.appendChild(element);
    await settle();
    return () => element.remove();
  });

  it('opens no list of its own: no options, no checkboxes', async () => {
    await type('бюджет');
    expect(element.querySelector('[role=listbox], [role=option], .search-list')).toBeNull();
  });

  it('hands what is typed to the legend', async () => {
    await type('мвр');
    expect(query()).toBe('мвр');
  });

  it('counts the series found, of all of them, only while there is text', async () => {
    expect(count()).toBeUndefined();
    await type('бюджет');
    expect(count()).toBe('2 от 3');
  });

  it('says so in the field when the text finds nothing', async () => {
    await type('няма такова');
    expect(count()).toBe('няма');
    expect(element.classList.contains('is-miss')).toBe(true);
  });

  it('clears the text from its button, keeping the focus', async () => {
    expect(clearButton()).toBeNull();
    await type('мвр');
    clearButton()!.click();
    await settle();
    expect(query()).toBe('');
    expect(clearButton()).toBeNull();
    expect(document.activeElement).toBe(field());
  });

  it('spends Escape on the text, and only then lets the chart have it', async () => {
    const reached = vi.fn();
    document.addEventListener('keydown', reached);
    await type('мвр');

    await escape();
    expect(query()).toBe('');
    expect(reached).not.toHaveBeenCalled();

    await escape();
    expect(reached).toHaveBeenCalledOnce();
    document.removeEventListener('keydown', reached);
  });
});
