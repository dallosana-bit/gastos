import { router, Stack, useLocalSearchParams } from 'expo-router';
import { formatCOP, type Expense, type GroupDetail } from '@gastos/shared';
import { errorMessage } from '@/lib/api';
import { formatDay } from '@/lib/format';
import { useExpenses, useGroup } from '@/lib/queries';
import { Balance, Button, Card, ErrorNote, Loading, PressableCard, Row, Screen, Section, Txt } from '@/ui';

export default function GroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const group = useGroup(id);
  const expenses = useExpenses(id);

  if (group.isPending) return <Loading />;
  if (!group.data) {
    return (
      <Screen>
        <ErrorNote message={errorMessage(group.error)} />
      </Screen>
    );
  }
  const data = group.data;
  const nameOf = (memberId: string) =>
    memberId === data.myMemberId
      ? 'Tú'
      : (data.members.find((m) => m.id === memberId)?.displayName ?? '—');
  const unassigned =
    data.splitMode === 'custom' ? data.members.filter((m) => m.shareBps === 0) : [];

  return (
    <Screen
      onRefresh={() => {
        void group.refetch();
        void expenses.refetch();
      }}
      refreshing={group.isRefetching}
      footer={<Button title="Agregar gasto" onPress={() => router.push(`/groups/${id}/expense`)} />}>
      <Stack.Screen
        options={{
          title: data.name,
          headerRight: () => (
            <Button title="Ajustes" kind="link" onPress={() => router.push(`/groups/${id}/settings`)} />
          ),
        }}
      />

      <Card>
        <Txt variant="label">Total gastado</Txt>
        <Txt variant="title">{formatCOP(data.total)}</Txt>
        {data.isPersonal ? null : <Balance amount={data.balances[data.myMemberId] ?? 0} />}
      </Card>

      {unassigned.length > 0 ? (
        <PressableCard onPress={() => router.push(`/groups/${id}/settings`)}>
          <Txt tone="negative">
            {unassigned.map((m) => m.displayName).join(', ')} no tiene porcentaje asignado y queda fuera
            de los gastos nuevos.
          </Txt>
          <Txt variant="small" tone="accent">
            Ajustar porcentajes
          </Txt>
        </PressableCard>
      ) : null}

      {data.isPersonal ? null : <Balances group={data} nameOf={nameOf} />}

      <Section title="Gastos">
        {expenses.data?.length === 0 ? <Txt tone="muted">Todavía no hay gastos.</Txt> : null}
        {expenses.data?.map((expense) => (
          <ExpenseRow key={expense.id} expense={expense} group={data} nameOf={nameOf} />
        ))}
        <ErrorNote message={expenses.error ? errorMessage(expenses.error) : null} />
      </Section>
    </Screen>
  );
}

function Balances({ group, nameOf }: { group: GroupDetail; nameOf: (id: string) => string }) {
  return (
    <Section title="Saldos">
      <Card>
        {group.members.map((member) => {
          const balance = group.balances[member.id] ?? 0;
          return (
            <Row key={member.id}>
              <Txt>{nameOf(member.id)}</Txt>
              <Txt tone={balance > 0 ? 'positive' : balance < 0 ? 'negative' : 'muted'}>
                {balance > 0 ? '+' : ''}
                {formatCOP(balance)}
              </Txt>
            </Row>
          );
        })}
      </Card>
      <Button
        title={group.transfers.length > 0 ? 'Saldar cuentas' : 'Pagos registrados'}
        kind="secondary"
        onPress={() => router.push(`/groups/${group.id}/settle`)}
      />
    </Section>
  );
}

function ExpenseRow({
  expense,
  group,
  nameOf,
}: {
  expense: Expense;
  group: GroupDetail;
  nameOf: (id: string) => string;
}) {
  const myShare = expense.splits.find((s) => s.memberId === group.myMemberId)?.amount ?? 0;
  const details = [
    formatDay(expense.date),
    expense.category,
    group.isPersonal
      ? null
      : expense.paidByMemberId === group.myMemberId
        ? 'Pagaste tú'
        : `Pagó ${nameOf(expense.paidByMemberId)}`,
  ].filter(Boolean);
  return (
    <PressableCard
      onPress={() =>
        router.push({ pathname: '/groups/[id]/expense', params: { id: group.id, expenseId: expense.id } })
      }>
      <Row>
        <Txt style={{ flexShrink: 1 }}>{expense.description ?? 'Gasto'}</Txt>
        <Txt variant="heading">{formatCOP(expense.amount)}</Txt>
      </Row>
      <Row>
        <Txt variant="small">{details.join(' · ')}</Txt>
        {group.isPersonal ? null : <Txt variant="small">Tu parte {formatCOP(myShare)}</Txt>}
      </Row>
    </PressableCard>
  );
}
