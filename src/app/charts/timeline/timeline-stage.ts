/* The chart's height and its two grids, in pixels. The lines' grid keeps the share
   of the window it always had; the rows' grid is as tall as its lanes, each lane
   as tall as that share would make it but kept between ROW_MIN_PX and ROW_MAX_PX:
   many rows switched on grow the chart and the page scrolls, few shrink it. */

/* A lane's bounds: below the minimum a name no longer reads, above the maximum a
   few rows would stand as slabs. */
export const ROW_MIN_PX = 18;
export const ROW_MAX_PX = 28;

/* The window's share the chart was given when the grids split it by percent: 70%
   of the window, never under 640px, 36% of it for the rows and 62% for the lines. */
const BASE_SHARE = 0.7;
const BASE_MIN_PX = 640;
const ROWS_SHARE = 0.36;
const LINES_SHARE = 0.62;

/* Above the rows' grid. */
export const GRID_TOP_PX = 4;
/* Between the grids: it need only hold the top half of the value axes' top
   figures, since the rows have no date labels and the axes no names. */
const GRID_GAP_PX = 14;
/* Under the lines' grid, for the x-axis line, label margin and text. */
export const XAXIS_LABELS_PX = 20;

export interface StageLayout {
  /** The canvas' height. */
  readonly height: number;
  /** The rows' grid's height, from `GRID_TOP_PX` down. */
  readonly ganttHeight: number;
  /** The lines' grid's top; it runs to `XAXIS_LABELS_PX` above the bottom. */
  readonly linesTop: number;
}

/**
 * @param lanes The lanes the shown rows take, `buildGanttCategories`' labels.
 * @param viewportHeight The window's inner height.
 */
export function stageLayout(lanes: number, viewportHeight: number): StageLayout {
  const base = Math.max(BASE_MIN_PX, viewportHeight * BASE_SHARE);
  const fair = (base * ROWS_SHARE - GRID_TOP_PX) / Math.max(lanes, 1);
  const row = Math.min(ROW_MAX_PX, Math.max(ROW_MIN_PX, fair));
  const ganttHeight = Math.round(row * Math.max(lanes, 1));
  const linesTop = GRID_TOP_PX + ganttHeight + GRID_GAP_PX;
  const height = linesTop + Math.round(base * LINES_SHARE);
  return { height, ganttHeight, linesTop };
}

/** Both grids' vertical placement, for `grid` in the option or an update of it. */
export function stageGrids(layout: StageLayout): [object, object] {
  return [
    { top: GRID_TOP_PX, height: layout.ganttHeight },
    { top: layout.linesTop, bottom: XAXIS_LABELS_PX },
  ];
}
