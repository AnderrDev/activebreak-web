import { matchesQuery, normalizeText } from './text-search';

describe('text search', () => {
  it('normalizes accents, case and spaces', () => {
    expect(normalizeText('  María Gómez ')).toBe('maria gomez');
  });

  it('matches any field and an empty query matches everything', () => {
    expect(matchesQuery('', ['Ana'])).toBe(true);
    expect(matchesQuery('gomez', ['María Gómez', 'maria@example.com'])).toBe(true);
    expect(matchesQuery('EXAMPLE', ['María Gómez', 'maria@example.com'])).toBe(true);
    expect(matchesQuery('pedro', ['María Gómez', undefined])).toBe(false);
  });
});
