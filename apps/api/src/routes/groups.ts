import { and, eq, or } from 'drizzle-orm';
import { Router } from 'express';
import {
  addMemberSchema,
  createGroupSchema,
  updateGroupSchema,
  type GroupSummary,
} from '@gastos/shared';
import { currentUser } from '../auth/session';
import type { Db } from '../db/client';
import { expenses, expenseSplits, groups, members, settlements } from '../db/schema';
import { HttpError, idParam, notFound } from '../http';
import {
  groupDetail,
  ledgerBalances,
  ledgerTotal,
  loadLedgers,
  loadMembers,
  requireMember,
  toMember,
} from './ledger';

export function groupRoutes(db: Db): Router {
  const router = Router();

  router.get('/groups', async (_req, res) => {
    const user = currentUser(res);
    const mine = await db
      .select({ group: groups, memberId: members.id })
      .from(members)
      .innerJoin(groups, eq(members.groupId, groups.id))
      .where(eq(members.userId, user.id));
    const ledgers = await loadLedgers(
      db,
      mine.map((m) => m.group.id),
    );
    const summaries: GroupSummary[] = mine.map(({ group, memberId }) => {
      const ledger = ledgers.get(group.id)!;
      return {
        id: group.id,
        name: group.name,
        isPersonal: group.isPersonal,
        memberCount: ledger.members.length,
        myBalance: ledgerBalances(ledger)[memberId] ?? 0,
        total: ledgerTotal(ledger),
      };
    });
    // Personal first, then by name.
    summaries.sort(
      (a, b) => Number(b.isPersonal) - Number(a.isPersonal) || a.name.localeCompare(b.name, 'es'),
    );
    res.json(summaries);
  });

  router.post('/groups', async (req, res) => {
    const user = currentUser(res);
    const input = createGroupSchema.parse(req.body);
    const { group, member } = await db.transaction(async (tx) => {
      const [group] = await tx.insert(groups).values({ name: input.name, createdBy: user.id }).returning();
      const [member] = await tx
        .insert(members)
        .values({ groupId: group!.id, userId: user.id, displayName: user.name })
        .returning();
      return { group: group!, member: member! };
    });
    res.status(201).json(await groupDetail(db, group, member.id));
  });

  router.get('/groups/:id', async (req, res) => {
    const { group, member } = await requireMember(db, idParam(req, 'id'), currentUser(res).id);
    res.json(await groupDetail(db, group, member.id));
  });

  router.patch('/groups/:id', async (req, res) => {
    const input = updateGroupSchema.parse(req.body);
    const { group, member } = await requireMember(db, idParam(req, 'id'), currentUser(res).id);

    const changesSplit = input.splitMode !== undefined || input.shares !== undefined;
    if (changesSplit && group.isPersonal) {
      throw new HttpError(400, 'El grupo personal no se reparte');
    }
    if (input.splitMode === 'custom' && group.splitMode !== 'custom' && !input.shares) {
      throw new HttpError(400, 'Indica el porcentaje de cada miembro');
    }
    if (input.shares) {
      // The percentages must name every member of the group exactly once.
      const current = await loadMembers(db, group.id);
      const given = new Set(input.shares.map((s) => s.memberId));
      const complete =
        given.size === input.shares.length &&
        given.size === current.length &&
        current.every((m) => given.has(m.id));
      if (!complete) throw new HttpError(400, 'Indica el porcentaje de cada miembro');
    }

    const updated = await db.transaction(async (tx) => {
      for (const share of input.shares ?? []) {
        await tx
          .update(members)
          .set({ shareBps: share.shareBps })
          .where(and(eq(members.id, share.memberId), eq(members.groupId, group.id)));
      }
      const [row] = await tx
        .update(groups)
        .set({ name: input.name ?? group.name, splitMode: input.splitMode ?? group.splitMode })
        .where(eq(groups.id, group.id))
        .returning();
      return row!;
    });
    res.json(await groupDetail(db, updated, member.id));
  });

  /** Adds a placeholder: someone in the group by name only, who can claim it later through an invite. */
  router.post('/groups/:id/members', async (req, res) => {
    const input = addMemberSchema.parse(req.body);
    const { group } = await requireMember(db, idParam(req, 'id'), currentUser(res).id);
    if (group.isPersonal) throw new HttpError(400, 'El grupo personal es solo tuyo');
    const [created] = await db
      .insert(members)
      .values({ groupId: group.id, displayName: input.displayName })
      .returning();
    res.status(201).json(toMember(created!));
  });

  /** Removes a member, but only one with no history; otherwise past expenses would lose who they belong to. */
  router.delete('/groups/:id/members/:memberId', async (req, res) => {
    const { group, member: me } = await requireMember(db, idParam(req, 'id'), currentUser(res).id);
    const memberId = idParam(req, 'memberId');
    const [target] = await db
      .select()
      .from(members)
      .where(and(eq(members.id, memberId), eq(members.groupId, group.id)));
    if (!target) throw notFound('Miembro no encontrado');
    if (target.id === me.id) throw new HttpError(400, 'No puedes quitarte a ti mismo');
    if (group.splitMode === 'custom' && target.shareBps > 0) {
      throw new HttpError(409, 'Reasigna su porcentaje antes de quitarlo');
    }
    const [[paid], [owes], [settled]] = await Promise.all([
      db.select({ id: expenses.id }).from(expenses).where(eq(expenses.paidByMemberId, memberId)).limit(1),
      db
        .select({ id: expenseSplits.expenseId })
        .from(expenseSplits)
        .where(eq(expenseSplits.memberId, memberId))
        .limit(1),
      db
        .select({ id: settlements.id })
        .from(settlements)
        .where(or(eq(settlements.fromMemberId, memberId), eq(settlements.toMemberId, memberId)))
        .limit(1),
    ]);
    if (paid || owes || settled) {
      throw new HttpError(409, 'No se puede quitar a alguien que ya tiene gastos o pagos');
    }
    await db.delete(members).where(eq(members.id, memberId));
    res.status(204).end();
  });

  return router;
}
