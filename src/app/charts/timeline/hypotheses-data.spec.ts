import { describe, expect, it } from 'vitest';

import budgetPeriods from '../../../../public/data/budget-periods.json';
import charts from '../../../../public/data/charts.json';
import hypothesesFile from '../../../../public/data/hypotheses.json';
import roles from '../../../../public/data/roles.json';
import { BUDGET_PERIOD_ROW, toBudgetPeriodGroup } from './budget-periods';
import { MAX_EXTRA_SEGMENTS } from './timeline-hypotheses';
import {
  BudgetPeriods,
  ChartSeries,
  GanttGroup,
  HypothesesData,
  HypothesisScope,
} from './timeline.model';

/* The shipped file itself: a hypothesis has to stay comparable with the line it names and
   cover exactly the time its scope spent in office. */
const data = hypothesesFile as unknown as HypothesesData;
const series = charts as unknown as ChartSeries[];
const groups = roles as unknown as GanttGroup[];
const DAY = 86_400_000;

/** Days per calendar year within the terms, the handover day going to the successor. */
function daysPerYear(terms: readonly (readonly [string, string])[]): Map<number, number> {
  const days = new Map<number, number>();
  for (const [from, to] of terms) {
    for (let t = Date.parse(from); t < Date.parse(to); t += DAY) {
      const year = new Date(t).getUTCFullYear();
      days.set(year, (days.get(year) ?? 0) + 1);
    }
  }
  return days;
}

/** The scope's stretches of time, each `[from, to)`: a term ends on the handover day, which goes
 *  to the successor, and a period's `to` is its last day. A role's `from` cuts off what is before. */
function termsOf(scope: HypothesisScope): (readonly [string, string])[] {
  if (!('role' in scope)) {
    const after = new Date(Date.parse(scope.to) + DAY).toISOString().slice(0, 10);
    return [[scope.from, after]];
  }
  const row = groups.find(({ name }) => name === scope.role);
  const from = scope.from ?? '';
  return (row?.items ?? [])
    .filter(({ name }) => name === scope.name)
    .map(({ value }) => value as unknown as [string, string])
    .filter(([, to]) => to > from)
    .map(([start, to]) => [start > from ? start : from, to] as const);
}

describe('public/data/hypotheses.json', () => {
  it('gives every hypothesis its own id, a statement and its author', () => {
    const ids = data.hypotheses.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const { id, statement, author } of data.hypotheses) {
      expect(statement.trim(), id).toBeTruthy();
      expect(author?.trim(), `${id} author`).toBeTruthy();
    }
  });

  /* A year outside the line's readings is one it does not reach yet, such as 1997 before a
     series opening in 1998; a missing year inside them would be a slip. */
  it('names a line that exists, with a reading for every year it covers within the line', () => {
    for (const { id, chartId, data: points } of data.hypotheses) {
      const line = series.find((s) => s.id === chartId);
      expect(line, id).toBeDefined();
      const dates = line!.data.map(({ date }) => date);
      const [first, last] = [dates[0], dates.at(-1)!];
      for (const { date } of points) {
        if (date >= first && date <= last) expect(dates.includes(date), `${id} ${date}`).toBe(true);
      }
    }
  });

  /* A trigger is clicked inside the quote, so it has to be there word for word. */
  it('takes each note’s trigger word for word from a quote of its hypothesis', () => {
    for (const { id, sources = [], highlights = [] } of data.hypotheses) {
      const quotes = sources.flatMap(({ quote }) => (quote ? [quote] : []));
      for (const { trigger } of highlights) {
        if (trigger === undefined) continue;
        expect(trigger.trim(), id).toBe(trigger);
        expect(trigger, id).toBeTruthy();
        expect(
          quotes.some((quote) => quote.includes(trigger)),
          `${id}: „${trigger}“`,
        ).toBe(true);
      }
    }
  });

  /* So is a reality trigger, inside the hypothesis' retelling. */
  it('takes each note’s reality trigger word for word from its hypothesis’ reality', () => {
    for (const { id, reality, highlights = [] } of data.hypotheses) {
      for (const { realityTrigger } of highlights) {
        if (realityTrigger === undefined) continue;
        expect(realityTrigger.trim(), id).toBe(realityTrigger);
        expect(reality?.includes(realityTrigger), `${id}: „${realityTrigger}“`).toBe(true);
      }
    }
  });

  it('cites each source with a name and a working link', () => {
    for (const { id, sources = [] } of data.hypotheses) {
      for (const source of sources) {
        expect(source.name.trim(), id).toBeTruthy();
        if (source.author !== undefined) expect(source.author.trim(), id).toBeTruthy();
        for (const url of source.link ?? []) expect(url, id).toMatch(/^https:\/\//);
        if (source.date) expect(source.date, id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    }
  });

  it('dates a source of every hypothesis, so the chart marks the day it was said', () => {
    for (const { id, sources = [] } of data.hypotheses) {
      expect(
        sources.some(({ date }) => !!date),
        id,
      ).toBe(true);
    }
  });

  it('says either an exact value or a bound at each point, never both', () => {
    for (const { id, data: points } of data.hypotheses) {
      for (const { date, value, above, below } of points) {
        const bounded = above !== undefined || below !== undefined;
        expect(value !== undefined || bounded, `${id} ${date}`).toBe(true);
        expect(value !== undefined && bounded, `${id} ${date}`).toBe(false);
        if (above !== undefined && below !== undefined)
          expect(above, `${id} ${date}`).toBeLessThan(below);
      }
    }
  });

  /* A hypothesis with no `data` draws no black line: it is read through its highlights alone. */
  it('covers each year its scope touches, by the days in roles.json or in its period', () => {
    for (const { id, scope, data: points } of data.hypotheses) {
      const terms = termsOf(scope);
      expect(terms.length, id).toBeGreaterThan(0);
      if (!points.length) continue;
      const expected = [...daysPerYear(terms)].map(([year, days]) => [`${year}-12-31`, days]);
      expect(
        points.map(({ date, daysCovered }) => [date, daysCovered]),
        id,
      ).toEqual(expected);
    }
  });

  /* A line set by a budget stands where `budget-periods.json` has that year's own law begin or
     end, so a corrected period cannot leave it behind. */
  it('marks days that are dated, labelled, and where their budget begins or ends', () => {
    const regimes = (budgetPeriods as unknown as BudgetPeriods).regimes;
    for (const { id, verticalLines = [], highlights = [] } of data.hypotheses) {
      const lines = [...verticalLines, ...highlights.flatMap((h) => h.verticalLines ?? [])];
      for (const { date, label, budgetYear, edge } of lines) {
        expect(date, id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(label.trim(), `${id} ${date}`).toBeTruthy();
        expect(budgetYear === undefined, `${id} ${date}: budgetYear and edge go together`).toBe(
          edge === undefined,
        );
        if (budgetYear === undefined) continue;
        const own = regimes.filter((r) => r.budgetYear === budgetYear && r.kind === 'own');
        expect(own.length, `${id} ${budgetYear}`).toBeGreaterThan(0);
        expect(date, `${id} ${budgetYear} ${edge}`).toBe(
          edge === 'start' ? own[0].from : own.at(-1)!.to,
        );
      }
    }
  });

  /* A shaded budget runs from the first day of its own law to the last day it ran, extended
     too, as `budget-periods.json` has it, so a corrected period cannot leave it behind. */
  it('shades budgets where their law begins and stops running', () => {
    const regimes = (budgetPeriods as unknown as BudgetPeriods).regimes;
    for (const { id, budgets = [] } of data.hypotheses) {
      for (const { budgetYear, from, to, label } of budgets) {
        expect(label.trim(), `${id} ${budgetYear}`).toBeTruthy();
        const own = regimes.filter((r) => r.budgetYear === budgetYear && r.kind === 'own');
        const all = regimes.filter((r) => r.budgetYear === budgetYear);
        expect(own.length, `${id} ${budgetYear}`).toBeGreaterThan(0);
        expect(from, `${id} ${budgetYear} from`).toBe(own[0].from);
        expect(to, `${id} ${budgetYear} to`).toBe(all.at(-1)!.to);
      }
    }
  });

  /* A highlight points at what is on the chart: bars the gantt draws, and readings of the
     hypothesis' own line. */
  it('points each highlight at bars that exist and at readings of its line', () => {
    const budgetRow = toBudgetPeriodGroup(budgetPeriods as unknown as BudgetPeriods);
    for (const {
      id,
      chartId,
      segment: own,
      highlights: notes = [],
      sources = [],
      data: claims,
    } of data.hypotheses) {
      /* A quote that lights the chart is held to what a note is. */
      const highlights = [
        ...notes,
        ...sources.flatMap((source) =>
          source.highlight ? [{ text: source.quote ?? '', ...source.highlight }] : [],
        ),
      ];
      const dates = series.find((s) => s.id === chartId)!.data.map(({ date }) => date);
      if (own) {
        expect(dates, `${id} segment from`).toContain(own.from);
        expect(dates, `${id} segment to`).toContain(own.to);
        expect(own.from < own.to, id).toBe(true);
      }
      highlights.forEach(
        (
          {
            text,
            trigger,
            realityTrigger,
            bars = [],
            segment,
            segments = [],
            alsoCharts = [],
            referenceLines = [],
            ownLine,
            claim,
          },
          index,
        ) => {
          const at = `${id} #${index + 1}`;
          /* A note with no text is not listed, so only a trigger can light it. */
          expect(text?.trim() || trigger || realityTrigger, at).toBeTruthy();
          for (const bar of bars) {
            const row =
              bar.row === BUDGET_PERIOD_ROW
                ? budgetRow
                : groups.find(({ name }) => name === bar.row);
            const found = row?.items.some(
              ({ name, value }) =>
                name === bar.name && (value as unknown as string[])[0] === bar.from,
            );
            expect(found, `${at} bar ${bar.row} ${bar.name}`).toBe(true);
          }
          if (segment) {
            expect(dates, `${at} segment from`).toContain(segment.from);
            expect(dates, `${at} segment to`).toContain(segment.to);
            expect(segment.from < segment.to, at).toBe(true);
            for (const other of alsoCharts) {
              const readings = series.find((s) => s.id === other)?.data.map(({ date }) => date);
              expect(readings, `${at} ${other}`).toBeDefined();
              expect(readings, `${at} ${other} from`).toContain(segment.from);
              expect(readings, `${at} ${other} to`).toContain(segment.to);
            }
          }
          if (claim) {
            const claimed = claims.map(({ date }) => date);
            expect(claimed, `${at} claim from`).toContain(claim.from);
            expect(claimed, `${at} claim to`).toContain(claim.to);
            expect(claim.from <= claim.to, at).toBe(true);
          }
          expect(segments.length <= MAX_EXTRA_SEGMENTS, `${at} segments`).toBe(true);
          for (const extra of segments) {
            expect(dates, `${at} segments from`).toContain(extra.from);
            expect(dates, `${at} segments to`).toContain(extra.to);
            expect(extra.from < extra.to, at).toBe(true);
          }
          expect(
            ownLine !== false || alsoCharts.length > 0,
            `${at} a note off its own line needs alsoCharts`,
          ).toBe(true);
          expect(
            alsoCharts.length === 0 || segment !== undefined,
            `${at} alsoCharts need a segment`,
          ).toBe(true);
          for (const { chartId: ref, text: said, from, to } of referenceLines) {
            expect([chartId, ...alsoCharts], `${at} reference line ${ref} is drawn out`).toContain(
              ref,
            );
            expect(
              segment !== undefined || (from !== undefined && to !== undefined),
              `${at} reference line ${ref} needs a segment or its own from and to`,
            ).toBe(true);
            expect(said === undefined || said.trim() !== '', `${at} ${ref} text`).toBe(true);
          }
        },
      );
    }
  });

  /* The text under the table is written out in the file, so it is held to the line it explains:
     each line names a year of `data`, in order and at most once, and gives the year's reading as
     the chart prints it. Years may be left out, e.g. to list only the ones that break the claim. */
  it('explains the black line year by year with the line’s own readings', () => {
    const shown = (value: number) => value.toFixed(1).replace('.', ',').replace('-', '−');
    for (const { id, chartId, description, data: points } of data.hypotheses) {
      if (!description) continue;
      const readings = new Map(
        series.find((s) => s.id === chartId)!.data.map((p) => [p.date, p.value]),
      );
      const years = points.map(({ date }) => date.slice(0, 4));
      let previous = -1;
      for (const line of description) {
        const index = years.indexOf(line.slice(0, 4));
        expect(line.slice(4, 7), `${id}: ${line}`).toBe(' г.');
        expect(index, `${id}: ${line} is a year of data, after the line before`).toBeGreaterThan(
          previous,
        );
        previous = index;
        const reading = readings.get(points[index].date);
        if (reading === undefined) expect(line, id).toContain('няма данни');
        else expect(line, id).toContain(`${shown(reading)}%`);
        if (reading! < 0) expect(line, id).toContain('дефицит');
        if (reading! > 0) expect(line, id).toContain('излишък');
      }
    }
  });
});
