import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Expense, GroupDetail, GroupSummary } from '@gastos/shared';
import { createApp } from '../src/create-app';
import { createLocalDb } from '../src/db/client';
import { loadEnv } from '../src/env';

const env = loadEnv({});
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  app = createApp(await createLocalDb(), env);
});

async function signIn(name: string) {
  const res = await request(app).post('/auth/dev-login').send({ name }).expect(200);
  const token = res.body.token as string;
  const as = {
    get: (url: string) => request(app).get(url).set('Authorization', `Bearer ${token}`),
    post: (url: string, body?: object) =>
      request(app).post(url).set('Authorization', `Bearer ${token}`).send(body),
    patch: (url: string, body: object) =>
      request(app).patch(url).set('Authorization', `Bearer ${token}`).send(body),
    delete: (url: string) => request(app).delete(url).set('Authorization', `Bearer ${token}`),
  };
  return { ...as, user: res.body.user as { id: string; name: string } };
}

/** A group with Ana (signed in) and a placeholder for Beto. */
async function groupOfTwo(name: string) {
  const ana = await signIn('Ana');
  const group = (await ana.post('/groups', { name }).expect(201)).body as GroupDetail;
  const beto = (await ana.post(`/groups/${group.id}/members`, { displayName: 'Beto' }).expect(201)).body;
  return { ana, groupId: group.id, anaId: group.myMemberId, betoId: beto.id as string };
}

const splitOf = (expense: Expense) =>
  Object.fromEntries(expense.splits.map((s) => [s.memberId, s.amount]));

describe('signing in', () => {
  it('rejects requests without a session', async () => {
    await request(app).get('/groups').expect(401);
    await request(app).get('/groups').set('Authorization', 'Bearer nope').expect(401);
  });

  it('gives a new user a personal group', async () => {
    const carla = await signIn('Carla');
    const groups = (await carla.get('/groups').expect(200)).body as GroupSummary[];
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ name: 'Personal', isPersonal: true, memberCount: 1, myBalance: 0 });
  });

  it('signing in again reuses the same user and personal group', async () => {
    const first = await signIn('Diego');
    const second = await signIn('Diego');
    expect(second.user.id).toBe(first.user.id);
    expect((await second.get('/groups')).body).toHaveLength(1);
  });

  it('ends the session on logout', async () => {
    const eva = await signIn('Eva');
    await eva.post('/auth/logout').expect(204);
    await eva.get('/groups').expect(401);
  });

  it('has no development sign-in once a real database is configured', async () => {
    const realEnv = loadEnv({ DATABASE_URL: 'postgres://example' });
    expect(realEnv.devLogin).toBe(false);
    const locked = createApp(await createLocalDb(), realEnv);
    await request(locked).post('/auth/dev-login').send({ name: 'Ana' }).expect(404);
  });
});

describe('expenses', () => {
  it('needs only an amount and who paid; the date is set on creation', async () => {
    const { ana, groupId, anaId } = await groupOfTwo('Casa');
    const before = Date.now();
    const expense = (
      await ana.post(`/groups/${groupId}/expenses`, { amount: 80_000, paidByMemberId: anaId }).expect(201)
    ).body as Expense;
    expect(expense.description).toBeNull();
    expect(expense.category).toBeNull();
    expect(new Date(expense.date).getTime()).toBeGreaterThanOrEqual(before - 1000);

    await ana.post(`/groups/${groupId}/expenses`, { paidByMemberId: anaId }).expect(400);
    await ana.post(`/groups/${groupId}/expenses`, { amount: 80_000 }).expect(400);
    await ana.post(`/groups/${groupId}/expenses`, { amount: 0, paidByMemberId: anaId }).expect(400);
    await ana.post(`/groups/${groupId}/expenses`, { amount: 10.5, paidByMemberId: anaId }).expect(400);
  });

  it('splits equally by default and the shares add up exactly', async () => {
    const { ana, groupId, anaId, betoId } = await groupOfTwo('Viaje');
    const expense = (
      await ana.post(`/groups/${groupId}/expenses`, { amount: 100_001, paidByMemberId: anaId })
    ).body as Expense;
    const split = splitOf(expense);
    expect(split[anaId]! + split[betoId]!).toBe(100_001);
    expect(Math.abs(split[anaId]! - split[betoId]!)).toBe(1);

    const group = (await ana.get(`/groups/${groupId}`)).body as GroupDetail;
    expect(group.balances[anaId]).toBe(split[betoId]);
    expect(group.balances[betoId]).toBe(-split[betoId]!);
    expect(group.transfers).toEqual([{ fromMemberId: betoId, toMemberId: anaId, amount: split[betoId] }]);
  });

  it('can split one expense differently from the group', async () => {
    const { ana, groupId, anaId, betoId } = await groupOfTwo('Cena');
    const expense = (
      await ana.post(`/groups/${groupId}/expenses`, {
        amount: 60_000,
        paidByMemberId: anaId,
        split: [{ memberId: betoId, weight: 1 }],
      })
    ).body as Expense;
    expect(splitOf(expense)).toEqual({ [betoId]: 60_000 });
  });

  it('keeps its proportions when only the amount is edited', async () => {
    const { ana, groupId, anaId, betoId } = await groupOfTwo('Mercado');
    const created = (
      await ana.post(`/groups/${groupId}/expenses`, {
        amount: 100_000,
        paidByMemberId: anaId,
        split: [
          { memberId: anaId, weight: 3 },
          { memberId: betoId, weight: 1 },
        ],
      })
    ).body as Expense;
    const edited = (await ana.patch(`/expenses/${created.id}`, { amount: 200_000, description: 'Éxito' }))
      .body as Expense;
    expect(splitOf(edited)).toEqual({ [anaId]: 150_000, [betoId]: 50_000 });
    expect(edited.description).toBe('Éxito');
  });

  it('can be deleted', async () => {
    const { ana, groupId, anaId } = await groupOfTwo('Borrar');
    const created = (await ana.post(`/groups/${groupId}/expenses`, { amount: 5_000, paidByMemberId: anaId }))
      .body as Expense;
    await ana.delete(`/expenses/${created.id}`).expect(204);
    expect((await ana.get(`/groups/${groupId}/expenses`)).body).toEqual([]);
  });
});

describe('group shares', () => {
  it('applies 70/30 to new expenses and leaves earlier ones as they were', async () => {
    const { ana, groupId, anaId, betoId } = await groupOfTwo('Apartamento');
    const before = (await ana.post(`/groups/${groupId}/expenses`, { amount: 100_000, paidByMemberId: anaId }))
      .body as Expense;

    await ana
      .patch(`/groups/${groupId}`, {
        splitMode: 'custom',
        shares: [
          { memberId: anaId, shareBps: 7000 },
          { memberId: betoId, shareBps: 3000 },
        ],
      })
      .expect(200);

    const after = (await ana.post(`/groups/${groupId}/expenses`, { amount: 100_000, paidByMemberId: anaId }))
      .body as Expense;
    expect(splitOf(after)).toEqual({ [anaId]: 70_000, [betoId]: 30_000 });

    const all = (await ana.get(`/groups/${groupId}/expenses`)).body as Expense[];
    expect(splitOf(all.find((e) => e.id === before.id)!)).toEqual({ [anaId]: 50_000, [betoId]: 50_000 });
  });

  it('rejects percentages that do not add up to 100 or skip a member', async () => {
    const { ana, groupId, anaId, betoId } = await groupOfTwo('Finca');
    await ana
      .patch(`/groups/${groupId}`, {
        splitMode: 'custom',
        shares: [
          { memberId: anaId, shareBps: 7000 },
          { memberId: betoId, shareBps: 2000 },
        ],
      })
      .expect(400);
    await ana
      .patch(`/groups/${groupId}`, { splitMode: 'custom', shares: [{ memberId: anaId, shareBps: 10_000 }] })
      .expect(400);
    await ana.patch(`/groups/${groupId}`, { splitMode: 'custom' }).expect(400);
  });

  it('a member added to a custom group starts at 0% and is left out until shares are reset', async () => {
    const { ana, groupId, anaId, betoId } = await groupOfTwo('Oficina');
    await ana.patch(`/groups/${groupId}`, {
      splitMode: 'custom',
      shares: [
        { memberId: anaId, shareBps: 6000 },
        { memberId: betoId, shareBps: 4000 },
      ],
    });
    const caro = (await ana.post(`/groups/${groupId}/members`, { displayName: 'Caro' })).body;
    expect(caro.shareBps).toBe(0);
    const expense = (await ana.post(`/groups/${groupId}/expenses`, { amount: 10_000, paidByMemberId: anaId }))
      .body as Expense;
    expect(splitOf(expense)).toEqual({ [anaId]: 6_000, [betoId]: 4_000 });
  });
});

describe('sharing a group', () => {
  it('lets a friend join by invite, claim their placeholder, and settle up', async () => {
    const { ana, groupId, anaId, betoId } = await groupOfTwo('Paseo');
    await ana.post(`/groups/${groupId}/expenses`, { amount: 90_000, paidByMemberId: anaId });
    const { token } = (await ana.post(`/groups/${groupId}/invites`).expect(201)).body;

    const beto = await signIn('Beto real');
    await beto.get(`/groups/${groupId}`).expect(404);

    const preview = (await beto.get(`/invites/${token}`).expect(200)).body;
    expect(preview).toMatchObject({ groupName: 'Paseo', alreadyMember: false });
    expect(preview.placeholders).toEqual([{ id: betoId, displayName: 'Beto' }]);

    await beto.post(`/invites/${token}/accept`, { claimMemberId: betoId }).expect(200);
    const group = (await beto.get(`/groups/${groupId}`).expect(200)).body as GroupDetail;
    expect(group.myMemberId).toBe(betoId);
    expect(group.members).toHaveLength(2);
    expect(group.balances[betoId]).toBe(-45_000);

    await beto
      .post(`/groups/${groupId}/settlements`, { fromMemberId: betoId, toMemberId: anaId, amount: 45_000 })
      .expect(201);
    const settled = (await ana.get(`/groups/${groupId}`)).body as GroupDetail;
    expect(settled.balances).toEqual({ [anaId]: 0, [betoId]: 0 });
    expect(settled.transfers).toEqual([]);

    // Accepting twice does not add a second membership.
    await beto.post(`/invites/${token}/accept`, {}).expect(200);
    expect(((await ana.get(`/groups/${groupId}`)).body as GroupDetail).members).toHaveLength(2);
  });

  it('adds the friend as a new member when they do not claim a placeholder', async () => {
    const { ana, groupId } = await groupOfTwo('Fiesta');
    const { token } = (await ana.post(`/groups/${groupId}/invites`)).body;
    const fer = await signIn('Fer');
    await fer.post(`/invites/${token}/accept`, {}).expect(200);
    const group = (await fer.get(`/groups/${groupId}`)).body as GroupDetail;
    expect(group.members.map((m) => m.displayName)).toEqual(['Ana', 'Beto', 'Fer']);
  });

  it('hides a group and its expenses from people who are not in it', async () => {
    const { ana, groupId, anaId } = await groupOfTwo('Privado');
    const expense = (await ana.post(`/groups/${groupId}/expenses`, { amount: 1_000, paidByMemberId: anaId }))
      .body as Expense;
    const stranger = await signIn('Extraño');
    await stranger.get(`/groups/${groupId}`).expect(404);
    await stranger.get(`/groups/${groupId}/expenses`).expect(404);
    await stranger.post(`/groups/${groupId}/expenses`, { amount: 1, paidByMemberId: anaId }).expect(404);
    await stranger.patch(`/expenses/${expense.id}`, { amount: 2 }).expect(404);
    await stranger.delete(`/expenses/${expense.id}`).expect(404);
    await stranger.post(`/groups/${groupId}/invites`).expect(404);
  });

  it('does not allow inviting people into a personal group', async () => {
    const gil = await signIn('Gil');
    const [personal] = (await gil.get('/groups')).body as GroupSummary[];
    await gil.post(`/groups/${personal!.id}/invites`).expect(400);
    await gil.post(`/groups/${personal!.id}/members`, { displayName: 'Otro' }).expect(400);
  });

  it('only removes members who have no expenses', async () => {
    const { ana, groupId, anaId, betoId } = await groupOfTwo('Limpieza');
    const extra = (await ana.post(`/groups/${groupId}/members`, { displayName: 'Sobra' })).body;
    await ana.delete(`/groups/${groupId}/members/${extra.id}`).expect(204);
    await ana.post(`/groups/${groupId}/expenses`, { amount: 2_000, paidByMemberId: anaId });
    await ana.delete(`/groups/${groupId}/members/${betoId}`).expect(409);
  });
});
