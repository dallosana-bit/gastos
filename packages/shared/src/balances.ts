import type { Share } from './split';

export type BalanceExpense = {
  paidByMemberId: string;
  amount: number;
  splits: Share[];
};

export type BalanceSettlement = {
  fromMemberId: string;
  toMemberId: string;
  amount: number;
};

export type Transfer = { fromMemberId: string; toMemberId: string; amount: number };

/**
 * Net position of each member: positive means the group owes them money,
 * negative means they owe the group. The values always add up to zero.
 */
export function computeBalances(
  memberIds: string[],
  expenses: BalanceExpense[],
  settlements: BalanceSettlement[],
): Record<string, number> {
  const balances: Record<string, number> = {};
  for (const id of memberIds) balances[id] = 0;
  const add = (id: string, delta: number) => {
    balances[id] = (balances[id] ?? 0) + delta;
  };

  for (const expense of expenses) {
    add(expense.paidByMemberId, expense.amount);
    for (const split of expense.splits) add(split.memberId, -split.amount);
  }
  // Paying someone back raises the payer's balance and lowers the receiver's.
  for (const settlement of settlements) {
    add(settlement.fromMemberId, settlement.amount);
    add(settlement.toMemberId, -settlement.amount);
  }
  return balances;
}

/**
 * Turns balances into a short list of payments that settles everyone:
 * repeatedly match the person who owes the most with the person owed the most.
 */
export function simplifyDebts(balances: Record<string, number>): Transfer[] {
  const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : 1);
  const debtors = Object.entries(balances)
    .filter(([, v]) => v < 0)
    .map(([id, v]) => ({ id, amount: -v }))
    .sort((a, b) => b.amount - a.amount || byId(a, b));
  const creditors = Object.entries(balances)
    .filter(([, v]) => v > 0)
    .map(([id, v]) => ({ id, amount: v }))
    .sort((a, b) => b.amount - a.amount || byId(a, b));

  const transfers: Transfer[] = [];
  let d = 0;
  let c = 0;
  while (d < debtors.length && c < creditors.length) {
    const debtor = debtors[d]!;
    const creditor = creditors[c]!;
    const amount = Math.min(debtor.amount, creditor.amount);
    transfers.push({ fromMemberId: debtor.id, toMemberId: creditor.id, amount });
    debtor.amount -= amount;
    creditor.amount -= amount;
    if (debtor.amount === 0) d += 1;
    if (creditor.amount === 0) c += 1;
  }
  return transfers;
}
