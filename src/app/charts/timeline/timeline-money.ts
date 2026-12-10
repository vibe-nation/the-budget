import { ChartSeries } from './timeline.model';

/* The irrevocably fixed rate the lev entered the euro area at. */
const EUR_TO_BGN = 1.95583;
const MONEY_STORAGE_KEY = 'the-budget.money';

export type Currency = 'EUR' | 'BGN';
export type Magnitude = 1_000_000_000 | 1_000_000 | 1_000 | 1;

/** How the line grid states an amount. */
export interface MoneyView {
  readonly currency: Currency;
  readonly magnitude: Magnitude;
}

/** The magnitude the reader picked, or `auto` for the one the lines on fit (`fittingMagnitude`). */
export type Scale = Magnitude | 'auto';

/** What the reader chose; the chart draws in the `MoneyView` it resolves to. */
export interface MoneyChoice {
  readonly currency: Currency;
  readonly magnitude: Scale;
}

export const DEFAULT_MONEY: MoneyView = { currency: 'EUR', magnitude: 1_000_000_000 };

interface CurrencyOption {
  readonly value: Currency;
  /** The sign on the button. */
  readonly label: string;
  /** The word: the button's tooltip and accessible name, and what follows an amount. */
  readonly name: string;
  readonly title: string;
  readonly ariaLabel: string;
}

const currencyOption = (value: Currency, label: string, name: string): CurrencyOption => ({ value, label, name, title: name, ariaLabel: name });

export const CURRENCIES: readonly CurrencyOption[] = [currencyOption('EUR', '€', 'евро'), currencyOption('BGN', 'лв.', 'лева')];

export const MAGNITUDES: readonly { readonly value: Magnitude; readonly label: string }[] = [
  { value: 1_000_000_000, label: 'млрд' },
  { value: 1_000_000, label: 'млн' },
  { value: 1_000, label: 'хил' },
  { value: 1, label: 'единици' },
];

/** The chart's choice of magnitude: the fixed ones, after the automatic one. */
export const SCALES: readonly { readonly value: Scale; readonly label: string }[] = [
  { value: 'auto', label: 'авто' },
  ...MAGNITUDES,
];

/**
 * The largest magnitude the biggest of the amounts, in units of a currency, reads at least 1 in:
 * so the line's figures are not all „0“. Plain units for amounts under 1, `null` for none.
 */
export function fittingMagnitude(amounts: readonly number[]): Magnitude | null {
  const largest = Math.max(...amounts.map(Math.abs).filter(Number.isFinite));
  if (largest === -Infinity) return null;
  return MAGNITUDES.find(({ value }) => largest >= value)?.value ?? 1;
}

const CURRENCY_ON_AXIS: Readonly<Record<Currency, string>> = { EUR: 'евро', BGN: 'лв.' };

/* „единици“ names the button, not the amount: a plain figure takes no prefix. */
export const magnitudePrefix = (magnitude: Magnitude) => (magnitude === 1 ? '' : `${MAGNITUDES.find(({ value }) => value === magnitude)?.label}. `);

const currencyName = (currency: Currency) => CURRENCIES.find(({ value }) => value === currency)?.name;

export const isMoney = ({ unit }: ChartSeries): boolean => unit === 'EUR' || unit === 'BGN';

/** Brings an amount to the reader's denomination: the series mix leva and euro. */
export function convertMoney(value: number, unit: ChartSeries['unit'], { currency, magnitude }: MoneyView): number {
  const toEur = unit === 'BGN' ? value / EUR_TO_BGN : value;
  return (currency === 'BGN' ? toEur * EUR_TO_BGN : toEur) / magnitude;
}

export const moneyAxisName = ({ currency, magnitude }: MoneyView) => `${magnitudePrefix(magnitude)}${CURRENCY_ON_AXIS[currency]}`;

/** What follows an amount in the tooltip, space included. */
export const moneySuffix = ({ currency, magnitude }: MoneyView) => ` ${magnitudePrefix(magnitude)}${currencyName(currency)}`;

const number = new Intl.NumberFormat('bg-BG', { maximumFractionDigits: 2 });
export const formatNumber = (value: number) => number.format(value);

/* Twice the largest amount on offer: the axis rounds its top tick up, which can
   add a digit, and a series switched on later must not outgrow the room left. */
export function widestMoneyLabel(charts: readonly ChartSeries[], money: MoneyView): string {
  const amounts = charts
    .filter(isMoney)
    .flatMap((chart) => chart.data.map((point) => Math.abs(convertMoney(point.value, chart.unit, money))));
  return formatNumber(Math.round(Math.max(0, ...amounts) * 2));
}

function isMoneyChoice(value: unknown): value is MoneyChoice {
  const { currency, magnitude } = (value ?? {}) as Partial<MoneyChoice>;
  return CURRENCIES.some((option) => option.value === currency) && SCALES.some((option) => option.value === magnitude);
}

/* localStorage throws when it is unavailable, and what it holds may predate the
   options on offer, so a bad read falls back to the default. */
export function readStoredMoney(): MoneyChoice {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(MONEY_STORAGE_KEY) ?? 'null');
    return isMoneyChoice(stored) ? stored : DEFAULT_MONEY;
  } catch {
    return DEFAULT_MONEY;
  }
}

export function storeMoney(money: MoneyChoice): void {
  try {
    localStorage.setItem(MONEY_STORAGE_KEY, JSON.stringify(money));
  } catch {
    /* Lost on reload; nothing else depends on it. */
  }
}
