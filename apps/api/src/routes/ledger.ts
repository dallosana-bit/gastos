import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import {
  computeBalances,
  simplifyDebts,
  type Expense,
  type GroupDetail,
  type Member,
  type Settlement,
} from '@gastos/shared';
import type { Db } from '../db/client';
import { expenses, expenseSplits, groups, members, settlements } from '../db/schema';
import { notFound } from '../http';

type GroupRow = typeof groups.$inferSelect;
type MemberRow = typeof members.$inferSelect;
type ExpenseRow = typeof expenses.$inferSelect;
type SettlementRow = typeof settlements.$inferSelect;

export type Ledger = { members: Member[]; expenses: Expense[]; settlements: Settlement[] };

export const toMember = (m: MemberRow): Member => ({
  id: m.id,
  displayName: m.displayName,
  userId: m.userId,
  shareBps: m.shareBps,
});

export const toSettlement = (s: SettlementRow): Settlement => ({
  id: s.id,
  groupId: s.groupId,
  fromMemberId: s.fromMemberId,
  toMemberId: s.toMemberId,
  amount: s.amount,
  date: s.date.toISOString(),
});

const toExpense = (e: ExpenseRow, splits: Expense['splits']): Expense => ({
  id: e.id,
  groupId: e.groupId,
  amount: e.amount,
  paidByMemberId: e.paidByMemberId,
  description: e.description,
  category: e.category,
  date: e.date.toISOString(),
  splits,
});

/** The group and the caller's membership in it. Groups you are not in look the same as groups that do not exist. */
export async function requireMember(db: Db, groupId: string, userId: string) {
  const [row] = await db
    .select({ group: groups, member: members })
    .from(members)
    .innerJoin(groups, eq(members.groupId, groups.id))
    .where(and(eq(members.groupId, groupId), eq(members.userId, userId)));
  if (!row) throw notFound('Grupo no encontrado');
  return row;
}

export async function loadMembers(db: Db, groupId: string): Promise<Member[]> {
  const rows = await db
    .select()
    .from(members)
    .where(eq(members.groupId, groupId))
    .orderBy(asc(members.createdAt), asc(members.id));
  return rows.map(toMember);
}

/**
 * Everything needed to work out balances for the given groups. Loaded in full
 * and summed in code with the shared functions: the app serves a handful of
 * people, and this keeps one single definition of how balances work.
 */
export async function loadLedgers(db: Db, groupIds: string[]): Promise<Map<string, Ledger>> {
  const ledgers = new Map<string, Ledger>();
  for (const id of groupIds) ledgers.set(id, { members: [], expenses: [], settlements: [] });
  if (groupIds.length === 0) return ledgers;

  const [memberRows, expenseRows, splitRows, settlementRows] = await Promise.all([
    db
      .select()
      .from(members)
      .where(inArray(members.groupId, groupIds))
      .orderBy(asc(members.createdAt), asc(members.id)),
    db
      .select()
      .from(expenses)
      .where(inArray(expenses.groupId, groupIds))
      .orderBy(desc(expenses.date), desc(expenses.createdAt)),
    db
      .select({
        expenseId: expenseSplits.expenseId,
        memberId: expenseSplits.memberId,
        amount: expenseSplits.amount,
      })
      .from(expenseSplits)
      .innerJoin(expenses, eq(expenseSplits.expenseId, expenses.id))
      .where(inArray(expenses.groupId, groupIds))
      .orderBy(asc(expenseSplits.memberId)),
    db
      .select()
      .from(settlements)
      .where(inArray(settlements.groupId, groupIds))
      .orderBy(desc(settlements.date), desc(settlements.createdAt)),
  ]);

  const splitsByExpense = new Map<string, Expense['splits']>();
  for (const s of splitRows) {
    const list = splitsByExpense.get(s.expenseId) ?? [];
    list.push({ memberId: s.memberId, amount: s.amount });
    splitsByExpense.set(s.expenseId, list);
  }
  for (const m of memberRows) ledgers.get(m.groupId)!.members.push(toMember(m));
  for (const e of expenseRows) {
    ledgers.get(e.groupId)!.expenses.push(toExpense(e, splitsByExpense.get(e.id) ?? []));
  }
  for (const s of settlementRows) ledgers.get(s.groupId)!.settlements.push(toSettlement(s));
  return ledgers;
}

export async function loadLedger(db: Db, groupId: string): Promise<Ledger> {
  return (await loadLedgers(db, [groupId])).get(groupId)!;
}

export function ledgerBalances(ledger: Ledger): Record<string, number> {
  return computeBalances(
    ledger.members.map((m) => m.id),
    ledger.expenses,
    ledger.settlements,
  );
}

export const ledgerTotal = (ledger: Ledger) => ledger.expenses.reduce((sum, e) => sum + e.amount, 0);

export async function groupDetail(db: Db, group: GroupRow, myMemberId: string): Promise<GroupDetail> {
  const ledger = await loadLedger(db, group.id);
  const balances = ledgerBalances(ledger);
  return {
    id: group.id,
    name: group.name,
    isPersonal: group.isPersonal,
    currency: group.currency,
    splitMode: group.splitMode,
    members: ledger.members,
    myMemberId,
    balances,
    transfers: simplifyDebts(balances),
    total: ledgerTotal(ledger),
  };
}

export async function loadExpense(db: Db, expenseId: string): Promise<Expense> {
  const [row] = await db.select().from(expenses).where(eq(expenses.id, expenseId));
  if (!row) throw notFound('Gasto no encontrado');
  const splits = await db
    .select({ memberId: expenseSplits.memberId, amount: expenseSplits.amount })
    .from(expenseSplits)
    .where(eq(expenseSplits.expenseId, expenseId))
    .orderBy(asc(expenseSplits.memberId));
  return toExpense(row, splits);
}
