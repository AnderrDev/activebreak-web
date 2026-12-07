import { uniqueId } from './unique-id';

describe('uniqueId', () => {
  it('returns different ids that keep the prefix', () => {
    const a = uniqueId('ab-field');
    const b = uniqueId('ab-field');
    expect(a).toMatch(/^ab-field-\d+$/);
    expect(a).not.toBe(b);
  });
});
