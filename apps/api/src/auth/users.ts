import { and, eq } from 'drizzle-orm';
import type { Db } from '../db/client';
import { groups, members, users } from '../db/schema';

type Profile = { googleSub: string | null; email: string; name: string; avatarUrl: string | null };

/**
 * Finds the user for a sign-in or creates them, and makes sure they have
 * their personal group. Matches on the Google account id first, then email.
 */
export async function upsertUser(db: Db, profile: Profile) {
  const email = profile.email.toLowerCase();
  let [user] = profile.googleSub
    ? await db.select().from(users).where(eq(users.googleSub, profile.googleSub))
    : [];
  if (!user) {
    [user] = await db.select().from(users).where(eq(users.email, email));
    if (user && profile.googleSub) {
      [user] = await db
        .update(users)
        .set({ googleSub: profile.googleSub, avatarUrl: profile.avatarUrl })
        .where(eq(users.id, user.id))
        .returning();
    }
  }
  if (!user) {
    [user] = await db
      .insert(users)
      .values({ googleSub: profile.googleSub, email, name: profile.name, avatarUrl: profile.avatarUrl })
      .returning();
  }
  if (!user) throw new Error('could not create user');
  await ensurePersonalGroup(db, user.id, user.name);
  return user;
}

async function ensurePersonalGroup(db: Db, userId: string, name: string) {
  const [existing] = await db
    .select({ id: groups.id })
    .from(groups)
    .where(and(eq(groups.createdBy, userId), eq(groups.isPersonal, true)));
  if (existing) return;
  await db.transaction(async (tx) => {
    const [group] = await tx
      .insert(groups)
      .values({ name: 'Personal', isPersonal: true, createdBy: userId })
      .returning();
    await tx.insert(members).values({ groupId: group!.id, userId, displayName: name });
  });
}
