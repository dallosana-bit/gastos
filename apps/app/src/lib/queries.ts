import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CreateExpenseInput,
  CreateSettlementInput,
  Expense,
  GroupDetail,
  GroupSummary,
  InvitePreview,
  Member,
  Settlement,
  UpdateExpenseInput,
  UpdateGroupInput,
} from '@gastos/shared';
import { api } from './api';

/**
 * Every query key starts with 'groups', and every change invalidates that
 * prefix. Refetching a little too much is fine at this size and means a
 * balance can never be left stale after an edit.
 */
const GROUPS = ['groups'] as const;

function useGroupMutation<TInput, TResult>(run: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: GROUPS }),
  });
}

export const useConfig = () =>
  useQuery({
    queryKey: ['config'],
    queryFn: () => api<{ google: boolean; devLogin: boolean }>('/config'),
  });

export const useGroups = () =>
  useQuery({ queryKey: GROUPS, queryFn: () => api<GroupSummary[]>('/groups') });

export const useGroup = (id: string) =>
  useQuery({ queryKey: [...GROUPS, id], queryFn: () => api<GroupDetail>(`/groups/${id}`) });

export const useExpenses = (groupId: string) =>
  useQuery({
    queryKey: [...GROUPS, groupId, 'expenses'],
    queryFn: () => api<Expense[]>(`/groups/${groupId}/expenses`),
  });

export const useSettlements = (groupId: string) =>
  useQuery({
    queryKey: [...GROUPS, groupId, 'settlements'],
    queryFn: () => api<Settlement[]>(`/groups/${groupId}/settlements`),
  });

export const useInvitePreview = (token: string, enabled: boolean) =>
  useQuery({
    queryKey: ['invite', token],
    queryFn: () => api<InvitePreview>(`/invites/${token}`),
    enabled,
    retry: false,
  });

export const useCreateGroup = () =>
  useGroupMutation((name: string) => api<GroupDetail>('/groups', { method: 'POST', body: { name } }));

export const useUpdateGroup = (groupId: string) =>
  useGroupMutation((body: UpdateGroupInput) =>
    api<GroupDetail>(`/groups/${groupId}`, { method: 'PATCH', body }),
  );

export const useAddMember = (groupId: string) =>
  useGroupMutation((displayName: string) =>
    api<Member>(`/groups/${groupId}/members`, { method: 'POST', body: { displayName } }),
  );

export const useRemoveMember = (groupId: string) =>
  useGroupMutation((memberId: string) =>
    api<void>(`/groups/${groupId}/members/${memberId}`, { method: 'DELETE' }),
  );

export const useCreateInvite = (groupId: string) =>
  useMutation({
    mutationFn: () => api<{ token: string; expiresAt: string }>(`/groups/${groupId}/invites`, { method: 'POST' }),
  });

export const useAcceptInvite = (token: string) =>
  useGroupMutation((claimMemberId: string | undefined) =>
    api<{ groupId: string }>(`/invites/${token}/accept`, { method: 'POST', body: { claimMemberId } }),
  );

export const useCreateExpense = (groupId: string) =>
  useGroupMutation((body: CreateExpenseInput) =>
    api<Expense>(`/groups/${groupId}/expenses`, { method: 'POST', body }),
  );

export const useUpdateExpense = () =>
  useGroupMutation(({ id, ...body }: UpdateExpenseInput & { id: string }) =>
    api<Expense>(`/expenses/${id}`, { method: 'PATCH', body }),
  );

export const useDeleteExpense = () =>
  useGroupMutation((id: string) => api<void>(`/expenses/${id}`, { method: 'DELETE' }));

export const useCreateSettlement = (groupId: string) =>
  useGroupMutation((body: CreateSettlementInput) =>
    api<Settlement>(`/groups/${groupId}/settlements`, { method: 'POST', body }),
  );

export const useDeleteSettlement = () =>
  useGroupMutation((id: string) => api<void>(`/settlements/${id}`, { method: 'DELETE' }));
