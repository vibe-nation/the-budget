import { describe, expect, it } from 'vitest';

import { GRID_TOP_PX, ROW_MAX_PX, ROW_MIN_PX, stageLayout } from './timeline-stage';

describe('stageLayout', () => {
  it('keeps the old 36% share for the rows while their lanes fit within bounds', () => {
    /* 1000px window: base 700, rows' share 252 - 4 = 248 over 10 lanes = 24.8px. */
    const layout = stageLayout(10, 1000);
    expect(layout.ganttHeight).toBe(248);
  });

  it('grows the rows grid and the chart once a lane would drop under the minimum', () => {
    const few = stageLayout(10, 1000);
    const many = stageLayout(30, 1000);
    expect(many.ganttHeight).toBe(30 * ROW_MIN_PX);
    expect(many.height - few.height).toBe(many.ganttHeight - few.ganttHeight);
  });

  it('shrinks the rows grid when a few lanes would be taller than the maximum', () => {
    expect(stageLayout(3, 1000).ganttHeight).toBe(3 * ROW_MAX_PX);
  });

  it('gives the lines the same height whatever the rows', () => {
    const lines = (lanes: number) => {
      const { height, linesTop } = stageLayout(lanes, 1000);
      return height - linesTop;
    };
    expect(lines(3)).toBe(lines(40));
  });

  it('starts the lines under the rows', () => {
    const { ganttHeight, linesTop } = stageLayout(12, 800);
    expect(linesTop).toBeGreaterThan(GRID_TOP_PX + ganttHeight);
  });

  it('sizes a short window as a 640px one', () => {
    expect(stageLayout(12, 300)).toEqual(stageLayout(12, 0));
  });
});
