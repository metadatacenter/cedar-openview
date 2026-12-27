import {displayDate} from './display-date';

describe('displayDate', () => {
  // Noon, so the day is the same in every time zone the suite runs in between -11 and +11.
  const stored = '2026-11-05T12:30:09Z';

  it('writes a date as a reader of each language does', () => {
    expect(displayDate(stored, 'en')).toMatch(/^5 Nov 2026, \d\d:\d\d$/);
    expect(displayDate(stored, null)).toBe(displayDate(stored, 'en'));
    expect(displayDate(stored, 'hu')).toMatch(/^2026\. nov\. 5\. \d\d:\d\d$/);
  });

  it.each(['last spring', '', '2026-13-45'])('leaves "%s", which is no date, as it is stored', (value) => {
    expect(displayDate(value, 'en')).toBe(value);
  });

  it('has nothing to say of a missing date', () => {
    expect(displayDate(undefined, 'en')).toBe('');
  });
});
