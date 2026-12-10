import { describe, expect, it } from 'vitest';

import { attachPlans } from './timeline-lines';
import { largestMagnitude, moneyInView, sameMoney, scaleOptions } from './timeline-scale';
import { ChartSeries } from './timeline.model';

const line = (
  id: string,
  unit: ChartSeries['unit'],
  values: number[],
  meta?: ChartSeries['meta'],
): ChartSeries => ({
  id,
  name: id,
  unit,
  ...(meta ? { meta } : {}),
  data: values.map((value, i) => ({ date: `${2000 + i}-12-31`, value })),
});

/* An institution's budget in the tens of millions, next to one in billions. */
const small = line('nso', 'EUR', [6_250_543, 48_890_956]);
const large = line('mvr', 'EUR', [900_000_000, 2_100_000_000]);
const percent = line('deficit', 'percent', [-2.9, 3.1]);
const charts = [small, large, percent];

describe('moneyInView', () => {
  describe('with the automatic scale', () => {
    it('fits the largest line on', () => {
      const auto = { currency: 'EUR', magnitude: 'auto' } as const;

      expect(moneyInView(auto, charts, {})).toEqual({ currency: 'EUR', magnitude: 1_000_000_000 });
      expect(moneyInView(auto, charts, { mvr: false })).toEqual({
        currency: 'EUR',
        magnitude: 1_000_000,
      });
    });

    it('fits the amounts in the currency they are read in', () => {
      /* 600 million euro is 1.17 billion leva. */
      const charts = [line('a', 'EUR', [600_000_000])];

      expect(moneyInView({ currency: 'EUR', magnitude: 'auto' }, charts, {}).magnitude).toBe(
        1_000_000,
      );
      expect(moneyInView({ currency: 'BGN', magnitude: 'auto' }, charts, {}).magnitude).toBe(
        1_000_000_000,
      );
    });

    it('leaves percentages and switched-off lines out, and keeps billions with no money line on', () => {
      const auto = { currency: 'BGN', magnitude: 'auto' } as const;

      expect(moneyInView(auto, charts, { nso: false, mvr: false })).toEqual({
        currency: 'BGN',
        magnitude: 1_000_000_000,
      });
    });

    it('counts a line’s plan along with it', () => {
      const withPlan = attachPlans([
        line('nso', 'EUR', [6_000_000]),
        line('nso-plan', 'EUR', [1_200_000_000], { planOf: 'nso' }),
      ]);

      expect(moneyInView({ currency: 'EUR', magnitude: 'auto' }, withPlan, {}).magnitude).toBe(
        1_000_000_000,
      );
    });
  });

  describe('with a magnitude picked', () => {
    const billions = { currency: 'EUR', magnitude: 1_000_000_000 } as const;

    it('steps down for a lone line too small for it', () => {
      expect(moneyInView(billions, charts, { mvr: false })).toEqual({
        currency: 'EUR',
        magnitude: 1_000_000,
      });
    });

    it('holds with several lines on, even if all are small', () => {
      const twoSmall = [small, line('nij', 'EUR', [3_600_000])];

      expect(moneyInView(billions, charts, {})).toEqual(billions);
      expect(moneyInView(billions, twoSmall, {})).toEqual(billions);
    });

    it('never steps up for a lone large line', () => {
      const thousands = { currency: 'EUR', magnitude: 1_000 } as const;

      expect(moneyInView(thousands, charts, { nso: false })).toEqual(thousands);
    });

    it('holds for a lone line it already fits', () => {
      expect(moneyInView(billions, charts, { nso: false })).toEqual(billions);
    });
  });
});

describe('largestMagnitude', () => {
  it('is the one a lone money line fits, percentages aside', () => {
    expect(largestMagnitude('EUR', charts, { mvr: false })).toBe(1_000_000);
  });

  it('leaves every magnitude open with several money lines on, or none', () => {
    expect(largestMagnitude('EUR', charts, {})).toBeNull();
    expect(largestMagnitude('EUR', charts, { nso: false, mvr: false })).toBeNull();
  });
});

describe('scaleOptions', () => {
  const disabled = (largest: Parameters<typeof scaleOptions>[0]) =>
    scaleOptions(largest)
      .filter((option) => option.disabled)
      .map(({ label }) => label);

  it('greys out the magnitudes above the largest, and says why', () => {
    expect(disabled(1_000_000)).toEqual(['млрд']);
    expect(disabled(1_000)).toEqual(['млрд', 'млн']);
    expect(scaleOptions(1_000_000).find(({ label }) => label === 'млрд')?.title).toContain(
      '1 млрд.',
    );
  });

  it('keeps `auto` and everything open without a limit', () => {
    expect(disabled(null)).toEqual([]);
    expect(disabled(1)).toEqual(['млрд', 'млн', 'хил']);
  });
});

describe('sameMoney', () => {
  it('compares currency and magnitude', () => {
    expect(sameMoney({ currency: 'EUR', magnitude: 1 }, { currency: 'EUR', magnitude: 1 })).toBe(
      true,
    );
    expect(sameMoney({ currency: 'EUR', magnitude: 1 }, { currency: 'BGN', magnitude: 1 })).toBe(
      false,
    );
  });
});
