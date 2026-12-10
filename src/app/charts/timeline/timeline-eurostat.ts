import {
  ChartPoint,
  ChartSeries,
  DatasetOption,
  EurostatGuide,
  EurostatRow,
} from './timeline.model';

/** Each dimension as Eurostat's data browser names it, for the reader to find it there. */
const DIMENSION_NAMES: Readonly<Record<string, string>> = {
  freq: 'Time frequency',
  unit: 'Unit of measure',
  sector: 'Sector',
  na_item: 'National accounts indicator (ESA 2010)',
  age: 'Age class',
  statinfo: 'Statistical information',
  coicop18: 'Classification of individual consumption by purpose (COICOP) - 2018',
};

/**
 * Dimensions left out of the directions: every series is Bulgaria's, and the years show on the
 * chart, so naming them only takes room.
 */
const GENERIC = new Set(['geo']);

const QUARTERLY: DatasetOption = { code: 'Q', label: { en: 'Quarterly', bg: 'Тримесечно' } };

function optionRow(dimension: string, { code, label }: DatasetOption): EurostatRow {
  const option = label?.en ?? code;
  return {
    dimension: DIMENSION_NAMES[dimension] ?? dimension,
    option,
    code,
    ...(label?.bg ? { meaning: label.bg } : {}),
  };
}

/**
 * What to pick on Eurostat's page to see this series, whose link opens the dataset's default view.
 * A point from another dataset, such as the latest quarter on a yearly line, gets that dataset's
 * own directions. Nothing for a series that isn't Eurostat's.
 */
export function eurostatGuide(
  chart: ChartSeries,
  point: ChartPoint | null = null,
): EurostatGuide | undefined {
  const selection = chart.dataset?.selection;
  const dataset = point?.dataset?.id ?? chart.dataset?.id;
  const url = chart.sources?.find(({ dataset_id }) => dataset_id === dataset)?.url[0];
  if (!selection || !dataset || !url?.includes('ec.europa.eu/eurostat')) return undefined;

  const quarterly = /Q\d$/.test(point?.dataset?.period ?? '');
  const rows = Object.entries(selection)
    .filter(([dimension]) => !GENERIC.has(dimension))
    .map(([dimension, option]) =>
      optionRow(dimension, dimension === 'freq' && quarterly ? QUARTERLY : option),
    );
  return { dataset, url, preset: url.includes('/bookmark/'), rows };
}
