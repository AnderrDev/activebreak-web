import { isValidNit, nitCheckDigit } from './nit';

describe('NIT check digit', () => {
  it('computes the DIAN check digit', () => {
    expect(nitCheckDigit('900123456')).toBe(8);
    expect(nitCheckDigit('860034313')).toBe(7);
    expect(nitCheckDigit('899999068')).toBe(1);
    expect(nitCheckDigit('000000000')).toBe(0);
  });

  it('accepts a correct NIT', () => {
    expect(isValidNit('900123456-8')).toBe(true);
    expect(isValidNit('860034313-7')).toBe(true);
    expect(isValidNit('899999068-1')).toBe(true);
  });

  it('rejects a wrong check digit or format', () => {
    expect(isValidNit('900123456-7')).toBe(false);
    expect(isValidNit('900123456')).toBe(false);
    expect(isValidNit('90012345-68')).toBe(false);
    expect(isValidNit('9001234567-8')).toBe(false);
    expect(isValidNit('abcdefghi-8')).toBe(false);
    expect(isValidNit('')).toBe(false);
  });
});
