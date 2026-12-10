#!/usr/bin/env node
// Saves a Eurostat view that opens with a series' options already picked, and prints its link.
//
// A dataset's plain link opens Eurostat's default view, and its URL can't set the options. A
// saved view can: the script does what „Customise your dataset“ and „Share / bookmark“ do on
// Eurostat's page. Every dimension is fixed to the selection („Static positions“) and Time takes
// every period („Always all positions“), so years Eurostat adds later show up in the view.
//
//   node bookmark.mjs <export.json> --select freq=A,unit=PC_GDP,sector=S13,na_item=B9,geo=BG
//   node bookmark.mjs <export.json> --select freq=A,unit=PC_GDP,sector=S13,na_item=B9,geo=EA21+BE+BG
//
// Values joined with `+` keep several codes of a dimension, as rows of the table. Without
// --write it only prints what it would save. With --write it saves the view and prints the link.

import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { openCube } from './jsonstat.mjs';

const BACKEND = 'https://ec.europa.eu/eurostat/databrowser-backend/api';
const HEADERS = { 'content-type': 'application/json', 'user-agent': 'research-client' };

/** The dataset's code as Eurostat's page knows it, such as `gov_10dd_edpt1`. */
export function datasetCode(ds) {
  const code = (ds.extension?.datastructure?.id ?? ds.extension?.id ?? '').split('$')[0];
  if (!code) throw new Error('The export names no dataset (extension.id).');
  return code.toLowerCase();
}

/** `freq=A,geo=EA21+BE` → `{ freq: ['A'], geo: ['EA21', 'BE'] }`. */
export function parseSelect(text) {
  return Object.fromEntries(
    (text ?? '')
      .split(',')
      .filter(Boolean)
      .map((pair) => {
        const [dim, value] = pair.split('=');
        if (!dim || !value) throw new Error(`--select takes dim=code pairs, got "${pair}"`);
        return [dim.trim(), value.split('+').map((code) => code.trim())];
      }),
  );
}

/**
 * The selection checked against the export: every dimension but time pinned, every code known.
 * Kept in the export's own order, which is the order Eurostat's page sends them in.
 */
export function pinnedDimensions(cube, select) {
  const dims = cube.ds.id.filter((dim) => dim !== cube.timeDim);
  const unknown = Object.keys(select).filter((dim) => !cube.codes[dim]);
  if (unknown.length) throw new Error(`Unknown dimension(s): ${unknown.join(', ')}. Have: ${dims.join(', ')}`);
  if (select[cube.timeDim]) throw new Error('Time is not selected: the view always takes every period.');

  return dims.map((dim) => {
    const codes = select[dim] ?? (cube.codes[dim].length === 1 ? cube.codes[dim] : null);
    if (!codes) throw new Error(`Pin ${dim}: one of ${cube.codes[dim].join(', ')}`);
    const missing = codes.filter((code) => !cube.codes[dim].includes(code));
    if (missing.length) throw new Error(`${dim} has no ${missing.join(', ')}`);
    return { code: dim, values: codes };
  });
}

/** What the view's table shows down its side: the dimension with several codes, else the country. */
function rowDimension(dims) {
  return dims.find(({ values }) => values.length > 1)?.code ?? (dims.some(({ code }) => code === 'geo') ? 'geo' : dims[0].code);
}

const locales = (value) => Object.fromEntries(['en', 'de', 'fr'].map((locale) => [locale, { locale, value }]));

/** The body of „Save and go to data view“: the custom dataset Eurostat makes from the selection. */
export function extractionBody(dims, { freq, maxTime }) {
  const cube = dims.map(({ code, values }) => ({ code, values, mode: 'STATIC' }));
  const labelByDimension = { ...Object.fromEntries(dims.map(({ code }) => [code, 'label'])), time: 'code' };

  return {
    query: { cube, freqAndTimeFilter: { [freq]: { code: 'time', mode: 'ALL', values: [] } } },
    presentations: [
      {
        names: locales(''),
        descriptions: locales(''),
        layoutFormat: { layoutAxes: { x1: 'time', x2: null, y1: rowDimension(dims), y2: null } },
        defaultView: 'view.table',
        preselection: dims.map(({ code, values }) => ({ code, multipleSelection: null, singleSelection: values[0] })),
        preselectionTimeFilter: { code: 'time', multipleSelection: null, singleSelection: maxTime, mode: 'ALL', from: null, to: null, fixed: null },
        jsonFormat: JSON.stringify({ decimalSeparator: '.', alignDecimals: false, labelOption: 'label', labelByDimension, thousandsSeparator: ' ' }),
      },
    ],
    useDimensionQueryValuesFor: JSON.stringify([...dims.map(({ code }) => code), 'time']),
    names: {},
  };
}

/* Eurostat's page sends these with every bookmark; the view keeps its defaults. */
const VIEW_OPTIONS = {
  classificationMethod: { current: 'quantile' },
  numberOfClassColors: { current: 6 },
  dataMapDisplay: { current: 'choropleth' },
  dataLabelDisplay: { current: 'tooltip' },
  customIntervals: [],
  scoringColorInterval: { 1: { color: '#ff0000' }, 2: { color: '#ffa500' }, 3: { color: '#ffff00' }, 4: { color: '#90EE90' }, 5: { color: '#006400' } },
  sortingOrder: { current: 'descending' },
  highLighted: [],
  barOptions: {
    dataNotAvailable: { show: true },
    barOrientation: { vertical: false },
    multipleBars: false,
    barchartBarWidth: 30,
    barchartBarHeight: 15,
    emptyValues: { show: true },
    zeroValues: { show: true },
    showData: { selected: true },
    colorPalette: { current: 'default' },
    barchartDisplayMode: { current: 'selected' },
    barchartLabelDisplayMode: { current: 'tooltip' },
  },
  lineOptions: {
    linechartDisplayMode: { current: 'highlighted' },
    linechartLabelDisplayMode: { current: 'tooltip' },
    enableLinechartBreaks: false,
    enableHighChartMarkers: true,
    Yaxis: { current: 'linear', options: { linear: 'linear', logarithmic: 'logarithmic' } },
  },
  tableOptions: {
    tableDisplayMode: { current: 'selected' },
    hideFlag: false,
    flags: 'sameCol',
    displayNotAvailable: true,
    hideEmptyRows: false,
    hideEmptyColumns: false,
    hideSeriesAttribute: false,
    hideSeriesInfo: true,
    hideTableFigures: false,
    rowHeight: 20,
  },
  mapOptions: {
    colorScale: { current: 'default' },
    mapLegendType: { current: 'list' },
    mapDisplayMode: { current: 'selected' },
    seaColor: { show: true },
    nutsLevelsDefaultMap: { geo: { nutsVersion: 2024 } },
  },
};

/** The body of „Share / bookmark“ on the custom dataset's table. */
export function bookmarkBody(dims, { freq, maxTime }) {
  const row = rowDimension(dims);
  const dimensionByCode = Object.fromEntries([
    ...dims.map(({ code, values }) => [code, { multipleSelection: values, singleSelection: values[0], singleSelectionPerFreq: {} }]),
    ['time', { multipleSelection: [], singleSelection: null, singleSelectionPerFreq: { [freq]: { singleSelection: null } } }],
  ]);
  const query = {
    dimensionByCode,
    layout: {
      presentationLayout: { a1: row, b1: 'time', a2: null, b2: null },
      tableLayoutConfig: { row, rowBreakdown: null, col: 'time', colBreakdown: null },
    },
    options: VIEW_OPTIONS,
    format: {
      decimalSeparator: '.',
      alignDecimals: false,
      labelOption: 'label',
      labelByDimension: { ...Object.fromEntries(dims.map(({ code }) => [code, 'label'])), time: 'code' },
      thousandsSeparator: ' ',
    },
    defaultView: 'view.table',
    dirty: false,
    sortModel: [],
  };

  return { query: JSON.stringify(query), lastTimeSelected: true, maxTime };
}

export const bookmarkUrl = (id) => `https://ec.europa.eu/eurostat/databrowser/bookmark/${id}?lang=en`;

async function post(path, body) {
  const response = await fetch(`${BACKEND}/${path}`, { method: 'POST', headers: HEADERS, body: JSON.stringify(body) });
  const text = await response.text();
  if (!response.ok) throw new Error(`${path} answered ${response.status}: ${text.slice(0, 300)}`);
  return text;
}

/** Saves the view: the custom dataset first, then the bookmark on its table. */
export async function saveView(dataset, dims, time) {
  const custom = (await post(`custom-extraction/1.0/LIVE/json/custom/${dataset}/create`, extractionBody(dims, time))).trim();
  if (!/^custom_\d+$/.test(custom)) throw new Error(`Unexpected answer to create: ${custom.slice(0, 200)}`);
  const extraction = `${dataset}__${custom}`;
  const saved = JSON.parse(await post(`bookmark/LIVE/save/${extraction}/view.table`, bookmarkBody(dims, time)));
  return { extraction, bookmark: saved.bookmark, url: bookmarkUrl(saved.bookmark) };
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { select: { type: 'string' }, write: { type: 'boolean', default: false } },
  });
  const [file] = positionals;
  if (!file) throw new Error('Usage: node bookmark.mjs <export.json> --select dim=code,dim=code+code [--write]');

  const ds = JSON.parse(readFileSync(file, 'utf8'));
  const cube = openCube(ds);
  const dataset = datasetCode(ds);
  const dims = pinnedDimensions(cube, parseSelect(values.select));
  const freq = dims.find(({ code }) => code === 'freq')?.values;
  if (freq?.length !== 1) throw new Error('Pin freq to one code: Time is taken whole for one frequency.');
  const withData = new Set();
  for (const { coords } of cube.observations()) withData.add(coords[cube.timeDim]);
  const maxTime = cube.codes[cube.timeDim].filter((time) => withData.has(time)).at(-1);
  const time = { freq: freq[0], maxTime };

  console.log(`${dataset}: Time = every period (latest ${maxTime})`);
  for (const { code, values: codes } of dims) console.log(`  ${code} = ${codes.join(', ')}`);

  if (!values.write) {
    console.log('Dry run: nothing saved. Pass --write to save the view on Eurostat.');
    return;
  }

  const { extraction, url } = await saveView(dataset, dims, time);
  console.log(`saved ${extraction}`);
  console.log(url);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
