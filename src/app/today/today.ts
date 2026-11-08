import { NgTemplateOutlet } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, TemplateRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { forkJoin } from 'rxjs';

import { CHARTS_URL } from '../charts/timeline/timeline-lines';
import { CURRENCIES, Currency, MAGNITUDES, Magnitude, MoneyView, readStoredMoney, storeMoney } from '../charts/timeline/timeline-money';
import { ChartSeries, TodayData } from '../charts/timeline/timeline.model';
import { NavSlot } from '../navigation/nav-slot';
import {
  SourceLink,
  TodayRow,
  barPercent,
  daysInYear,
  formatAmount,
  formatYearAmount,
  fullCitation,
  perDay,
  perMonth,
  readTodayMagnitude,
  sourceLabel,
  sourceLinks,
  storeTodayMagnitude,
  toTodayRows,
  todayTotal,
} from './today-table';

const TODAY_URL = 'data/today.json';

/** One row of the table, everything already formatted. */
interface TodayCell {
  /** By position, as a name won't do for an element id. Rows keep their order when the view changes. */
  readonly id: string;
  readonly name: string;
  readonly abbr?: string;
  readonly daily: string;
  readonly monthly: string;
  readonly total: string;
  readonly barPercent: number;
  readonly sourceLabel: string;
  readonly citations: readonly { readonly text: string; readonly links: readonly SourceLink[] }[];
  readonly parts: readonly TodayCell[];
}

interface TableView {
  readonly year: number;
  readonly money: MoneyView;
  /** The amount a full-width bar stands for. */
  readonly largest: number;
}

function toCell(row: TodayRow, view: TableView, id: string): TodayCell {
  const { year, money, largest } = view;
  return {
    id,
    name: row.name,
    abbr: row.abbr,
    daily: formatAmount(perDay(row.amount, year), money),
    monthly: formatAmount(perMonth(row.amount), money),
    total: formatYearAmount(row.amount, money),
    barPercent: barPercent(row.amount, largest),
    sourceLabel: sourceLabel(row),
    citations: row.sources.map((source) => ({ text: fullCitation(source), links: sourceLinks(source) })),
    parts: row.parts.map((part, index) => toCell(part, view, `${id}-${index}`)),
  };
}

@Component({
  selector: 'app-today',
  imports: [NgTemplateOutlet],
  templateUrl: './today.html',
  styleUrl: './today.css',
})
export class Today {
  private readonly http = inject(HttpClient);
  private readonly navSlot = inject(NavSlot);

  protected readonly toolbar = viewChild.required<TemplateRef<unknown>>('toolbar');
  protected readonly currencies = CURRENCIES;
  protected readonly magnitudes = MAGNITUDES;

  /* The currency is the reader's across the site. The scale is this page's own. */
  protected readonly money = signal<MoneyView>({ currency: readStoredMoney().currency, magnitude: readTodayMagnitude() });

  private readonly data = signal<{ readonly year: number; readonly rows: readonly TodayRow[] } | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly year = computed(() => this.data()?.year ?? null);
  protected readonly days = computed(() => {
    const year = this.year();
    return year === null ? null : daysInYear(year);
  });

  protected readonly cells = computed<readonly TodayCell[]>(() => {
    const data = this.data();
    if (!data) return [];
    /* The rows come largest first. */
    const view: TableView = { year: data.year, money: this.money(), largest: data.rows[0]?.amount ?? 0 };
    return data.rows.map((row, index) => toCell(row, view, `today-source-${index}`));
  });

  protected readonly total = computed(() => {
    const data = this.data();
    if (!data?.rows.length) return null;
    const amount = todayTotal(data.rows);
    return {
      daily: formatAmount(perDay(amount, data.year), this.money()),
      monthly: formatAmount(perMonth(amount), this.money()),
      total: formatYearAmount(amount, this.money()),
    };
  });

  /** The act most rows cite, which the note names once so the rows need not. */
  protected readonly law = computed(() => this.data()?.rows.find((row) => !row.lawShort)?.sources[0] ?? null);

  /** The ids of the rows whose full source is showing. */
  protected readonly openSources = signal<ReadonlySet<string>>(new Set());

  constructor() {
    effect((onCleanup) => {
      this.navSlot.content.set(this.toolbar());
      onCleanup(() => this.navSlot.content.set(null));
    });

    forkJoin({
      today: this.http.get<TodayData>(TODAY_URL),
      charts: this.http.get<ChartSeries[]>(CHARTS_URL),
    }).subscribe({
      next: ({ today, charts }) => this.data.set({ year: today.year, rows: toTodayRows(today, charts) }),
      error: (err) => this.error.set(`Данните не можаха да се заредят (${err?.status ?? 'мрежова грешка'}).`),
    });
  }

  protected toggleSource(id: string): void {
    this.openSources.update((open) => {
      const next = new Set(open);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  /** The mouse's shortcut. The source button stays the way in for the keyboard and screen readers. */
  protected toggleFromRow(id: string): void {
    /* Dragging across a figure to copy it also ends in a click. */
    if (window.getSelection()?.isCollapsed === false) return;
    this.toggleSource(id);
  }

  protected setCurrency(currency: Currency): void {
    this.money.update((money) => ({ ...money, currency }));
    /* Read afresh, so the chart keeps its own scale. */
    storeMoney({ ...readStoredMoney(), currency });
  }

  protected setMagnitude(magnitude: Magnitude): void {
    this.money.update((money) => ({ ...money, magnitude }));
    storeTodayMagnitude(magnitude);
  }
}
