import { describe, expect, it } from 'vitest';
import { computeBalances, simplifyDebts } from './balances';

describe('computeBalances', () => {
  it('credits the payer and charges each share', () => {
    const balances = computeBalances(
      ['a', 'b'],
      [
        {
          paidByMemberId: 'a',
          amount: 100_000,
          splits: [
            { memberId: 'a', amount: 70_000 },
            { memberId: 'b', amount: 30_000 },
          ],
        },
      ],
      [],
    );
    expect(balances).toEqual({ a: 30_000, b: -30_000 });
  });

  it('a settlement cancels the debt', () => {
    const balances = computeBalances(
      ['a', 'b'],
      [
        {
          paidByMemberId: 'a',
          amount: 100_000,
          splits: [
            { memberId: 'a', amount: 50_000 },
            { memberId: 'b', amount: 50_000 },
          ],
        },
      ],
      [{ fromMemberId: 'b', toMemberId: 'a', amount: 50_000 }],
    );
    expect(balances).toEqual({ a: 0, b: 0 });
  });

  it('a personal group never owes anything', () => {
    const balances = computeBalances(
      ['me'],
      [{ paidByMemberId: 'me', amount: 20_000, splits: [{ memberId: 'me', amount: 20_000 }] }],
      [],
    );
    expect(balances).toEqual({ me: 0 });
  });
});

describe('simplifyDebts', () => {
  it('settles three people with two payments', () => {
    const transfers = simplifyDebts({ a: 60_000, b: -20_000, c: -40_000 });
    expect(transfers).toEqual([
      { fromMemberId: 'c', toMemberId: 'a', amount: 40_000 },
      { fromMemberId: 'b', toMemberId: 'a', amount: 20_000 },
    ]);
  });

  it('returns nothing when everyone is even', () => {
    expect(simplifyDebts({ a: 0, b: 0 })).toEqual([]);
  });

  it('leaves everyone at zero after the payments', () => {
    const balances: Record<string, number> = { a: 75_000, b: 5_000, c: -30_000, d: -50_000 };
    for (const t of simplifyDebts(balances)) {
      balances[t.fromMemberId]! += t.amount;
      balances[t.toMemberId]! -= t.amount;
    }
    expect(Object.values(balances).every((v) => v === 0)).toBe(true);
  });
});
