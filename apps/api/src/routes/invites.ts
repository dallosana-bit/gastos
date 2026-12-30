import { and, eq, gt, isNull } from 'drizzle-orm';
import { Router } from 'express';
import { acceptInviteSchema, type InvitePreview } from '@gastos/shared';
import { currentUser, randomToken } from '../auth/session';
import type { Db } from '../db/client';
import { groups, invites, members } from '../db/schema';
import { HttpError, idParam, notFound } from '../http';
import { requireMember } from './ledger';

const INVITE_DAYS = 7;

export function inviteRoutes(db: Db): Router {
  const router = Router();

  /** A link several people can use until it expires, meant to be pasted into a chat. */
  router.post('/groups/:id/invites', async (req, res) => {
    const user = currentUser(res);
    const { group } = await requireMember(db, idParam(req, 'id'), user.id);
    if (group.isPersonal) throw new HttpError(400, 'El grupo personal es solo tuyo');
    const [invite] = await db
      .insert(invites)
      .values({
        token: randomToken(18),
        groupId: group.id,
        createdBy: user.id,
        expiresAt: new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000),
      })
      .returning();
    res.status(201).json({ token: invite!.token, expiresAt: invite!.expiresAt.toISOString() });
  });

  async function findInvite(token: string | string[] | undefined) {
    if (typeof token !== 'string') throw notFound('Invitación no encontrada');
    const [row] = await db
      .select({ invite: invites, group: groups })
      .from(invites)
      .innerJoin(groups, eq(invites.groupId, groups.id))
      .where(and(eq(invites.token, token), gt(invites.expiresAt, new Date())));
    if (!row) throw notFound('La invitación no existe o ya venció');
    return row;
  }

  const findMembership = async (groupId: string, userId: string) => {
    const [row] = await db
      .select()
      .from(members)
      .where(and(eq(members.groupId, groupId), eq(members.userId, userId)));
    return row;
  };

  router.get('/invites/:token', async (req, res) => {
    const { group } = await findInvite(req.params.token);
    const placeholders = await db
      .select({ id: members.id, displayName: members.displayName })
      .from(members)
      .where(and(eq(members.groupId, group.id), isNull(members.userId)));
    const preview: InvitePreview = {
      groupId: group.id,
      groupName: group.name,
      placeholders,
      alreadyMember: Boolean(await findMembership(group.id, currentUser(res).id)),
    };
    res.json(preview);
  });

  router.post('/invites/:token/accept', async (req, res) => {
    const user = currentUser(res);
    const input = acceptInviteSchema.parse(req.body ?? {});
    const { group } = await findInvite(req.params.token);
    if (await findMembership(group.id, user.id)) {
      res.json({ groupId: group.id });
      return;
    }
    if (input.claimMemberId) {
      // Only an unclaimed placeholder of this group can be taken over.
      const [claimed] = await db
        .update(members)
        .set({ userId: user.id })
        .where(
          and(
            eq(members.id, input.claimMemberId),
            eq(members.groupId, group.id),
            isNull(members.userId),
          ),
        )
        .returning();
      if (!claimed) throw new HttpError(409, 'Ese miembro ya no está disponible');
    } else {
      await db.insert(members).values({ groupId: group.id, userId: user.id, displayName: user.name });
    }
    res.json({ groupId: group.id });
  });

  return router;
}
