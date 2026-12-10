import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openCube } from './jsonstat.mjs';
import { bookmarkBody, bookmarkUrl, datasetCode, extractionBody, parseSelect, pinnedDimensions } from './bookmark.mjs';

const fixture = () => ({
  class: 'dataset',
  id: ['freq', 'unit', 'geo', 'time'],
  size: [1, 2, 3, 2],
  dimension: {
    freq: { category: { index: { A: 0 } } },
    unit: { category: { index: { PC_GDP: 0, MIO_EUR: 1 } } },
    geo: { category: { index: { EA21: 0, BE: 1, BG: 2 } } },
    time: { category: { index: { 2024: 0, 2025: 1 } } },
  },
  value: { 0: 1, 1: 2 },
  extension: { id: 'GOV_10DD_EDPT1', datastructure: { id: 'GOV_10DD_EDPT1$DEFAULTVIEW' } },
});

const time = { freq: 'A', maxTime: '2025' };

test('the dataset code is lower case, without the view suffix', () => {
  assert.equal(datasetCode(fixture()), 'gov_10dd_edpt1');
});

test('a selection keeps several codes joined with +', () => {
  assert.deepEqual(parseSelect('unit=PC_GDP,geo=EA21+BE'), { unit: ['PC_GDP'], geo: ['EA21', 'BE'] });
  assert.throws(() => parseSelect('unit'), /dim=code/);
});

test('every dimension but time is pinned, in the export order', () => {
  const cube = openCube(fixture());
  assert.deepEqual(pinnedDimensions(cube, parseSelect('geo=BG,unit=PC_GDP')), [
    { code: 'freq', values: ['A'] },
    { code: 'unit', values: ['PC_GDP'] },
    { code: 'geo', values: ['BG'] },
  ]);
  assert.throws(() => pinnedDimensions(cube, parseSelect('geo=BG')), /Pin unit/);
  assert.throws(() => pinnedDimensions(cube, parseSelect('geo=PL,unit=PC_GDP')), /geo has no PL/);
  assert.throws(() => pinnedDimensions(cube, parseSelect('geo=BG,unit=PC_GDP,time=2025')), /every period/);
});

test('the custom dataset fixes each dimension and takes every period', () => {
  const dims = pinnedDimensions(openCube(fixture()), parseSelect('geo=EA21+BE,unit=PC_GDP'));
  const body = extractionBody(dims, time);
  assert.deepEqual(body.query.cube.map(({ code, mode }) => `${code}:${mode}`), ['freq:STATIC', 'unit:STATIC', 'geo:STATIC']);
  assert.deepEqual(body.query.freqAndTimeFilter, { A: { code: 'time', mode: 'ALL', values: [] } });
  assert.deepEqual(body.presentations[0].layoutFormat.layoutAxes, { x1: 'time', x2: null, y1: 'geo', y2: null });
  assert.equal(body.presentations[0].preselectionTimeFilter.mode, 'ALL');
});

test('the bookmark lists the countries as rows and the years as columns', () => {
  const dims = pinnedDimensions(openCube(fixture()), parseSelect('geo=EA21+BE,unit=PC_GDP'));
  const body = bookmarkBody(dims, time);
  const query = JSON.parse(body.query);
  assert.deepEqual(query.dimensionByCode.geo.multipleSelection, ['EA21', 'BE']);
  assert.deepEqual(query.dimensionByCode.time, { multipleSelection: [], singleSelection: null, singleSelectionPerFreq: { A: { singleSelection: null } } });
  assert.deepEqual(query.layout.tableLayoutConfig, { row: 'geo', rowBreakdown: null, col: 'time', colBreakdown: null });
  assert.equal(body.maxTime, '2025');
  assert.equal(body.lastTimeSelected, true);
});

test('a link opens the saved view in English', () => {
  assert.equal(bookmarkUrl('abc'), 'https://ec.europa.eu/eurostat/databrowser/bookmark/abc?lang=en');
});
