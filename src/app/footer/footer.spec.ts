import { pageUrl } from './footer';

describe('pageUrl', () => {
  it('gives the site root for the chart', () => {
    expect(pageUrl('/')).toBe('https://vibe-nation.github.io/the-budget/');
  });

  it('gives a hash address for another page', () => {
    expect(pageUrl('/today')).toBe('https://vibe-nation.github.io/the-budget/#/today');
  });

  it('drops the query and the fragment', () => {
    expect(pageUrl('/?lines=debt&currency=bgn')).toBe('https://vibe-nation.github.io/the-budget/');
    expect(pageUrl('/documentation#sources')).toBe(
      'https://vibe-nation.github.io/the-budget/#/documentation',
    );
  });
});
