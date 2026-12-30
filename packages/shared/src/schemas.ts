import { z } from 'zod';
import { FULL_SHARE_BPS } from './split';

const id = z.uuid();
const name = z.string().trim().min(1).max(60);
const amount = z.number().int().positive().max(2_000_000_000);

export const createGroupSchema = z.object({ name });

export const updateGroupSchema = z
  .object({
    name: name.optional(),
    splitMode: z.enum(['equal', 'custom']).optional(),
    /** Percentage per member in basis points (7000 = 70%). Required when switching to custom. */
    shares: z
      .array(z.object({ memberId: id, shareBps: z.number().int().min(0).max(FULL_SHARE_BPS) }))
      .optional(),
  })
  .refine(
    (v) => !v.shares || v.shares.reduce((sum, s) => sum + s.shareBps, 0) === FULL_SHARE_BPS,
    { message: 'Los porcentajes deben sumar 100%', path: ['shares'] },
  );

export const addMemberSchema = z.object({ displayName: name });

const expenseFields = {
  amount,
  paidByMemberId: id,
  description: z.string().trim().max(200).nullish(),
  category: z.string().trim().max(40).nullish(),
  /** ISO date-time. Defaults to the moment of creation. */
  date: z.iso.datetime({ offset: true }).optional(),
  /**
   * Overrides the group's default split for this expense only. Weights are
   * relative: [1, 1] splits in half, and exact peso amounts work as weights too.
   */
  split: z
    .array(z.object({ memberId: id, weight: z.number().positive().max(2_000_000_000) }))
    .min(1)
    .optional(),
};

export const createExpenseSchema = z.object(expenseFields);
export const updateExpenseSchema = z.object(expenseFields).partial();

export const createSettlementSchema = z
  .object({ fromMemberId: id, toMemberId: id, amount })
  .refine((v) => v.fromMemberId !== v.toMemberId, {
    message: 'El pago debe ser entre dos personas distintas',
    path: ['toMemberId'],
  });

export const acceptInviteSchema = z.object({
  /** Take over a placeholder member instead of joining as a new one. */
  claimMemberId: id.optional(),
});

export type CreateGroupInput = z.infer<typeof createGroupSchema>;
export type UpdateGroupInput = z.infer<typeof updateGroupSchema>;
export type AddMemberInput = z.infer<typeof addMemberSchema>;
export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>;
export type CreateSettlementInput = z.infer<typeof createSettlementSchema>;
export type AcceptInviteInput = z.infer<typeof acceptInviteSchema>;
