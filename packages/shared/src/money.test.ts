import { describe, expect, it } from 'vitest';
import { formatCOP, parseCOP } from './money';

describe('formatCOP', () => {
  it('groups thousands with dots', () => {
    expect(formatCOP(0)).toBe('$ 0');
    expect(formatCOP(950)).toBe('$ 950');
    expect(formatCOP(45_000)).toBe('$ 45.000');
    expect(formatCOP(1_234_567)).toBe('$ 1.234.567');
    expect(formatCOP(-30_000)).toBe('-$ 30.000');
  });
});

describe('parseCOP', () => {
  it('reads typed amounts', () => {
    expect(parseCOP('45000')).toBe(45_000);
    expect(parseCOP('$ 1.234.567')).toBe(1_234_567);
    expect(parseCOP('')).toBeNull();
    expect(parseCOP('abc')).toBeNull();
  });
});
