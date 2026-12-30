import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** Google's stable account id. Empty only for development sign-ins. */
  googleSub: text('google_sub').unique(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  avatarUrl: text('avatar_url'),
  createdAt: createdAt(),
});

export const sessions = pgTable('sessions', {
  /** SHA-256 of the token the client holds; the token itself is never stored. */
  tokenHash: text('token_hash').primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

/** One-time codes handed to the app after Google sign-in, swapped for a session within a minute. */
export const authCodes = pgTable('auth_codes', {
  codeHash: text('code_hash').primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

export const splitMode = pgEnum('split_mode', ['equal', 'custom']);

export const groups = pgTable('groups', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  currency: text('currency').notNull().default('COP'),
  /** Each user gets one personal group with themselves as the only member. */
  isPersonal: boolean('is_personal').notNull().default(false),
  splitMode: splitMode('split_mode').notNull().default('equal'),
  createdBy: uuid('created_by')
    .notNull()
    .references(() => users.id),
  createdAt: createdAt(),
});

export const members = pgTable(
  'members',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    /** Empty for a placeholder: someone added by name who has not joined yet. */
    userId: uuid('user_id').references(() => users.id),
    displayName: text('display_name').notNull(),
    /** Share of new expenses in basis points (7000 = 70%). Only used when the group's split mode is custom. */
    shareBps: integer('share_bps').notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [unique('members_group_user').on(t.groupId, t.userId), index('members_user').on(t.userId)],
);

export const expenses = pgTable(
  'expenses',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    paidByMemberId: uuid('paid_by_member_id')
      .notNull()
      .references(() => members.id),
    /** Whole pesos. */
    amount: integer('amount').notNull(),
    description: text('description'),
    category: text('category'),
    date: timestamp('date', { withTimezone: true }).notNull().defaultNow(),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index('expenses_group_date').on(t.groupId, t.date)],
);

/**
 * What each member owes for one expense. Written when the expense is saved,
 * so changing a group's shares later never rewrites past expenses.
 */
export const expenseSplits = pgTable(
  'expense_splits',
  {
    expenseId: uuid('expense_id')
      .notNull()
      .references(() => expenses.id, { onDelete: 'cascade' }),
    memberId: uuid('member_id')
      .notNull()
      .references(() => members.id),
    amount: integer('amount').notNull(),
  },
  (t) => [primaryKey({ columns: [t.expenseId, t.memberId] })],
);

/** A payment from one member to another to settle up. */
export const settlements = pgTable(
  'settlements',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    fromMemberId: uuid('from_member_id')
      .notNull()
      .references(() => members.id),
    toMemberId: uuid('to_member_id')
      .notNull()
      .references(() => members.id),
    amount: integer('amount').notNull(),
    date: timestamp('date', { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [index('settlements_group').on(t.groupId)],
);

export const invites = pgTable('invites', {
  token: text('token').primaryKey(),
  groupId: uuid('group_id')
    .notNull()
    .references(() => groups.id, { onDelete: 'cascade' }),
  createdBy: uuid('created_by')
    .notNull()
    .references(() => users.id),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});
