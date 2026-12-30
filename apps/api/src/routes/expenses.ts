import { eq } from 'drizzle-orm';
import { Router } from 'express';
import {
  createExpenseSchema,
  createSettlementSchema,
  groupDefaultWeights,
  splitByWeights,
  updateExpenseSchema,
  type Member,
  type Share,
  type SplitMode,
  type Weight,
} from '@gastos/shared';
import { currentUser } from '../auth/session';
import type { Db } from '../db/client';
import { expenses, expenseSplits, settlements } from '../db/schema';
import { HttpError, idParam, notFound } from '../http';
import { loadExpense, loadLedger, loadMembers, requireMember, toSettlement } from './ledger';

/** Empty text is stored as nothing, so "optional" fields have one way of being empty. */
const blankToNull = (value: string | null | undefined) => value?.trim() || null;

function assertInGroup(groupMembers: Member[], memberId: string) {
  if (!groupMembers.some((m) => m.id === memberId)) {
    throw new HttpError(400, 'Esa persona no pertenece al grupo');
  }
}

/**
 * Works out who owes what for an expense: the split given for this expense
 * if there is one, otherwise the group's configured shares.
 */
function resolveShares(
  amount: number,
  splitMode: SplitMode,
  groupMembers: Member[],
  split: Weight[] | undefined,
): Share[] {
  if (split) {
    for (const s of split) assertInGroup(groupMembers, s.memberId);
    if (new Set(split.map((s) => s.memberId)).size !== split.length) {
      throw new HttpError(400, 'Cada persona puede aparecer una sola vez en el reparto');
    }
    return splitByWeights(amount, split);
  }
  const weights = groupDefaultWeights(splitMode, groupMembers);
  if (!weights.some((w) => w.weight > 0)) {
    throw new HttpError(400, 'Configura los porcentajes del grupo antes de agregar gastos');
  }
  return splitByWeights(amount, weights);
}

export function expenseRoutes(db: Db): Router {
  const router = Router();

  router.get('/groups/:id/expenses', async (req, res) => {
    const { group } = await requireMember(db, idParam(req, 'id'), currentUser(res).id);
    res.json((await loadLedger(db, group.id)).expenses);
  });

  router.post('/groups/:id/expenses', async (req, res) => {
    const user = currentUser(res);
    const input = createExpenseSchema.parse(req.body);
    const { group } = await requireMember(db, idParam(req, 'id'), user.id);
    const groupMembers = await loadMembers(db, group.id);
    assertInGroup(groupMembers, input.paidByMemberId);
    const shares = resolveShares(input.amount, group.splitMode, groupMembers, input.split);

    const expenseId = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(expenses)
        .values({
          groupId: group.id,
          paidByMemberId: input.paidByMemberId,
          amount: input.amount,
          description: blankToNull(input.description),
          category: blankToNull(input.category),
          date: input.date ? new Date(input.date) : new Date(),
          createdBy: user.id,
        })
        .returning({ id: expenses.id });
      await tx.insert(expenseSplits).values(shares.map((s) => ({ ...s, expenseId: created!.id })));
      return created!.id;
    });
    res.status(201).json(await loadExpense(db, expenseId));
  });

  router.patch('/expenses/:id', async (req, res) => {
    const input = updateExpenseSchema.parse(req.body);
    const existing = await loadExpense(db, idParam(req, 'id'));
    const { group } = await requireMember(db, existing.groupId, currentUser(res).id);
    const groupMembers = await loadMembers(db, group.id);
    if (input.paidByMemberId) assertInGroup(groupMembers, input.paidByMemberId);

    const amount = input.amount ?? existing.amount;
    let shares: Share[] | null = null;
    if (input.split) {
      shares = resolveShares(amount, group.splitMode, groupMembers, input.split);
    } else if (amount !== existing.amount) {
      // Keep the proportions this expense was saved with, not the group's current ones.
      shares = splitByWeights(
        amount,
        existing.splits.map((s) => ({ memberId: s.memberId, weight: s.amount })),
      );
    }

    await db.transaction(async (tx) => {
      await tx
        .update(expenses)
        .set({
          amount,
          paidByMemberId: input.paidByMemberId ?? existing.paidByMemberId,
          description:
            input.description === undefined ? existing.description : blankToNull(input.description),
          category: input.category === undefined ? existing.category : blankToNull(input.category),
          date: input.date ? new Date(input.date) : new Date(existing.date),
        })
        .where(eq(expenses.id, existing.id));
      if (shares) {
        await tx.delete(expenseSplits).where(eq(expenseSplits.expenseId, existing.id));
        await tx.insert(expenseSplits).values(shares.map((s) => ({ ...s, expenseId: existing.id })));
      }
    });
    res.json(await loadExpense(db, existing.id));
  });

  router.delete('/expenses/:id', async (req, res) => {
    const existing = await loadExpense(db, idParam(req, 'id'));
    await requireMember(db, existing.groupId, currentUser(res).id);
    await db.delete(expenses).where(eq(expenses.id, existing.id));
    res.status(204).end();
  });

  router.get('/groups/:id/settlements', async (req, res) => {
    const { group } = await requireMember(db, idParam(req, 'id'), currentUser(res).id);
    res.json((await loadLedger(db, group.id)).settlements);
  });

  router.post('/groups/:id/settlements', async (req, res) => {
    const input = createSettlementSchema.parse(req.body);
    const { group } = await requireMember(db, idParam(req, 'id'), currentUser(res).id);
    const groupMembers = await loadMembers(db, group.id);
    assertInGroup(groupMembers, input.fromMemberId);
    assertInGroup(groupMembers, input.toMemberId);
    const [created] = await db
      .insert(settlements)
      .values({ groupId: group.id, ...input })
      .returning();
    res.status(201).json(toSettlement(created!));
  });

  router.delete('/settlements/:id', async (req, res) => {
    const [existing] = await db.select().from(settlements).where(eq(settlements.id, idParam(req, 'id')));
    if (!existing) throw notFound('Pago no encontrado');
    await requireMember(db, existing.groupId, currentUser(res).id);
    await db.delete(settlements).where(eq(settlements.id, existing.id));
    res.status(204).end();
  });

  return router;
}
