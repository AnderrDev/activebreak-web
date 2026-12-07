// DIAN check digit, the same algorithm the API uses (guide §13.2).
const NIT_WEIGHTS = [41, 37, 29, 23, 19, 17, 13, 7, 3];

/** Check digit (0-9) of the nine digits of a NIT. */
export function nitCheckDigit(nineDigits: string): number {
  const sum = nineDigits
    .split('')
    .reduce((acc, digit, i) => acc + Number(digit) * NIT_WEIGHTS[i], 0);
  const remainder = sum % 11;
  return remainder > 1 ? 11 - remainder : remainder;
}

/** True for `#########-#` with a correct check digit. */
export function isValidNit(taxId: string): boolean {
  if (!/^\d{9}-\d$/.test(taxId)) return false;
  const [digits, check] = taxId.split('-');
  return nitCheckDigit(digits) === Number(check);
}
