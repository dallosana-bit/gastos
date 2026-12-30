export type Weight = { memberId: string; weight: number };
export type Share = { memberId: string; amount: number };

/**
 * Divides `amount` between members in proportion to their weights.
 *
 * The shares always add up to exactly `amount`: each member first gets their
 * proportional share rounded down, then the pesos left over go one at a time
 * to the members with the largest fractional remainder. Ties are broken by
 * memberId so the same input always gives the same result.
 *
 * Members with weight 0 are left out of the result.
 */
export function splitByWeights(amount: number, weights: Weight[]): Share[] {
  if (!Number.isInteger(amount) || amount < 0) {
    throw new Error('amount must be a non-negative integer');
  }
  const active = weights.filter((w) => w.weight > 0);
  if (active.some((w) => !Number.isFinite(w.weight))) {
    throw new Error('weights must be finite numbers');
  }
  const total = active.reduce((sum, w) => sum + w.weight, 0);
  if (active.length === 0 || total <= 0) {
    throw new Error('at least one member must have a share');
  }

  const rows = active.map((w) => {
    const exact = (amount * w.weight) / total;
    const floor = Math.floor(exact);
    return { memberId: w.memberId, amount: floor, remainder: exact - floor };
  });

  let leftover = amount - rows.reduce((sum, r) => sum + r.amount, 0);
  const byRemainder = [...rows].sort(
    (a, b) => b.remainder - a.remainder || (a.memberId < b.memberId ? -1 : 1),
  );
  for (const row of byRemainder) {
    if (leftover <= 0) break;
    row.amount += 1;
    leftover -= 1;
  }

  return rows.map(({ memberId, amount }) => ({ memberId, amount }));
}

export type SplitMode = 'equal' | 'custom';

/** 100% expressed in basis points; custom group shares must add up to this. */
export const FULL_SHARE_BPS = 10_000;

/**
 * The default weights for a new expense in a group: everyone equal, or each
 * member's configured percentage when the group uses custom shares.
 */
export function groupDefaultWeights(
  splitMode: SplitMode,
  members: { id: string; shareBps: number }[],
): Weight[] {
  return members.map((m) => ({
    memberId: m.id,
    weight: splitMode === 'equal' ? 1 : m.shareBps,
  }));
}
