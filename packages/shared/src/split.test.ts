import { describe, expect, it } from 'vitest';
import { groupDefaultWeights, splitByWeights } from './split';

const total = (shares: { amount: number }[]) => shares.reduce((s, x) => s + x.amount, 0);

describe('splitByWeights', () => {
  it('splits 70/30', () => {
    expect(
      splitByWeights(100_000, [
        { memberId: 'a', weight: 7000 },
        { memberId: 'b', weight: 3000 },
      ]),
    ).toEqual([
      { memberId: 'a', amount: 70_000 },
      { memberId: 'b', amount: 30_000 },
    ]);
  });

  it('gives the leftover peso to one member so the total is exact', () => {
    const shares = splitByWeights(100, [
      { memberId: 'a', weight: 1 },
      { memberId: 'b', weight: 1 },
      { memberId: 'c', weight: 1 },
    ]);
    expect(shares.map((s) => s.amount)).toEqual([34, 33, 33]);
    expect(total(shares)).toBe(100);
  });

  it('gives leftovers to the largest remainders first', () => {
    // 3 pesos split 70/30: the exact shares are 2.1 and 0.9, so the spare peso goes to b
    const shares = splitByWeights(3, [
      { memberId: 'a', weight: 70 },
      { memberId: 'b', weight: 30 },
    ]);
    expect(shares).toEqual([
      { memberId: 'a', amount: 2 },
      { memberId: 'b', amount: 1 },
    ]);
  });

  it('leaves out members with no share', () => {
    const shares = splitByWeights(50_000, [
      { memberId: 'a', weight: 1 },
      { memberId: 'b', weight: 0 },
    ]);
    expect(shares).toEqual([{ memberId: 'a', amount: 50_000 }]);
  });

  it('always adds up, for awkward amounts and weights', () => {
    for (const amount of [1, 7, 999, 12_345, 1_000_001]) {
      const shares = splitByWeights(amount, [
        { memberId: 'a', weight: 3333 },
        { memberId: 'b', weight: 3333 },
        { memberId: 'c', weight: 3334 },
      ]);
      expect(total(shares)).toBe(amount);
    }
  });

  it('rejects a split where nobody has a share', () => {
    expect(() => splitByWeights(100, [{ memberId: 'a', weight: 0 }])).toThrow();
  });
});

describe('groupDefaultWeights', () => {
  const members = [
    { id: 'a', shareBps: 7000 },
    { id: 'b', shareBps: 3000 },
  ];

  it('ignores percentages in equal mode', () => {
    expect(groupDefaultWeights('equal', members)).toEqual([
      { memberId: 'a', weight: 1 },
      { memberId: 'b', weight: 1 },
    ]);
  });

  it('uses percentages in custom mode', () => {
    expect(groupDefaultWeights('custom', members)).toEqual([
      { memberId: 'a', weight: 7000 },
      { memberId: 'b', weight: 3000 },
    ]);
  });
});
