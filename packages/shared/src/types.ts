import type { Transfer } from './balances';
import type { Share, SplitMode } from './split';

/** Shapes the API returns. Dates travel as ISO strings. */

export type User = { id: string; name: string; email: string; avatarUrl: string | null };

export type Member = {
  id: string;
  displayName: string;
  /** null for a placeholder: someone added by name who has not joined yet. */
  userId: string | null;
  shareBps: number;
};

export type GroupSummary = {
  id: string;
  name: string;
  isPersonal: boolean;
  memberCount: number;
  /** Your net position in the group: positive means you are owed money. */
  myBalance: number;
  /** Everything spent in the group. */
  total: number;
};

export type GroupDetail = {
  id: string;
  name: string;
  isPersonal: boolean;
  currency: string;
  splitMode: SplitMode;
  members: Member[];
  myMemberId: string;
  balances: Record<string, number>;
  transfers: Transfer[];
  total: number;
};

export type Expense = {
  id: string;
  groupId: string;
  amount: number;
  paidByMemberId: string;
  description: string | null;
  category: string | null;
  date: string;
  splits: Share[];
};

export type Settlement = {
  id: string;
  groupId: string;
  fromMemberId: string;
  toMemberId: string;
  amount: number;
  date: string;
};

export type InvitePreview = {
  groupId: string;
  groupName: string;
  /** Placeholder members the person joining can claim as themselves. */
  placeholders: { id: string; displayName: string }[];
  alreadyMember: boolean;
};
