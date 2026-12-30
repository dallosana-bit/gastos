/**
 * Amounts are whole Colombian pesos stored as integers. COP has no centavos
 * in everyday use, so there is no minor unit to convert to or from.
 */
export const CURRENCY = 'COP';

/** 1234567 -> "$ 1.234.567". Written by hand so it does not depend on Intl locale data on Android. */
export function formatCOP(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const digits = Math.abs(Math.trunc(amount)).toString();
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}$ ${grouped}`;
}

/** Reads what a person typed ("1.234.567", "$ 45000", "45,000") into whole pesos, or null when it is not an amount. */
export function parseCOP(input: string): number | null {
  const digits = input.replace(/[^\d]/g, '');
  if (digits.length === 0) return null;
  const value = Number(digits);
  return Number.isSafeInteger(value) ? value : null;
}
