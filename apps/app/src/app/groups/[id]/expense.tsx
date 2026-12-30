import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  formatCOP,
  groupDefaultWeights,
  parseCOP,
  type Expense,
  type GroupDetail,
  type Weight,
} from '@gastos/shared';
import { errorMessage } from '@/lib/api';
import { bpsToPercent, fromDayInput, toDayInput } from '@/lib/format';
import { goBackOr } from '@/lib/navigation';
import { useCreateExpense, useDeleteExpense, useExpenses, useGroup, useUpdateExpense } from '@/lib/queries';
import {
  Button,
  Chip,
  ChipRow,
  confirmAction,
  ErrorNote,
  Field,
  Loading,
  Screen,
  Section,
  Txt,
} from '@/ui';

const CATEGORIES = ['Mercado', 'Comida', 'Transporte', 'Servicios', 'Arriendo', 'Salud', 'Ocio', 'Otros'];

/** Adds an expense, or edits one when the route carries ?expenseId=. */
export default function ExpenseScreen() {
  const { id, expenseId } = useLocalSearchParams<{ id: string; expenseId?: string }>();
  const group = useGroup(id);
  const expenses = useExpenses(id);

  if (group.isPending || (expenseId && expenses.isPending)) return <Loading />;
  const existing = expenseId ? expenses.data?.find((e) => e.id === expenseId) : undefined;
  if (!group.data || (expenseId && !existing)) {
    return (
      <Screen>
        <ErrorNote message={group.error ? errorMessage(group.error) : 'Este gasto ya no existe.'} />
      </Screen>
    );
  }
  // The form keeps its own copy of the values, so it mounts only once the data is here.
  return <ExpenseForm group={group.data} existing={existing} />;
}

function ExpenseForm({ group, existing }: { group: GroupDetail; existing?: Expense }) {
  const [amount, setAmount] = useState<number | null>(existing?.amount ?? null);
  const [paidBy, setPaidBy] = useState(existing?.paidByMemberId ?? group.myMemberId);
  const [description, setDescription] = useState(existing?.description ?? '');
  const [category, setCategory] = useState<string | null>(existing?.category ?? null);
  const [day, setDay] = useState(existing ? toDayInput(existing.date) : '');
  // null means "use the group's split"; otherwise the members this expense is shared between.
  const [participants, setParticipants] = useState<string[] | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const createExpense = useCreateExpense(group.id);
  const updateExpense = useUpdateExpense();
  const deleteExpense = useDeleteExpense();
  const saving = createExpense.isPending || updateExpense.isPending;
  const nameOf = (memberId: string) =>
    group.members.find((m) => m.id === memberId)?.displayName ?? '—';

  const defaultWeights = groupDefaultWeights(group.splitMode, group.members);
  const leave = () => goBackOr(`/groups/${group.id}`);

  const customSplit = (): Weight[] | undefined => {
    if (!participants) return undefined;
    const chosen = defaultWeights.filter((w) => participants.includes(w.memberId));
    // Keep the group's proportions between the people chosen; if none of them has one, split evenly.
    return chosen.some((w) => w.weight > 0) ? chosen.filter((w) => w.weight > 0) : chosen.map((w) => ({ ...w, weight: 1 }));
  };

  const save = () => {
    setFormError(null);
    if (!amount) return setFormError('Escribe el monto.');
    if (participants?.length === 0) return setFormError('Elige al menos una persona para el reparto.');
    const date = existing && day !== toDayInput(existing.date) ? fromDayInput(day) : undefined;
    if (date === null) return setFormError('La fecha debe tener el formato AAAA-MM-DD.');

    const body = {
      amount,
      paidByMemberId: paidBy,
      description: description.trim() || null,
      category,
      split: customSplit(),
      ...(date ? { date } : {}),
    };
    const done = { onSuccess: leave };
    if (existing) updateExpense.mutate({ id: existing.id, ...body }, done);
    else createExpense.mutate(body, done);
  };

  const remove = async () => {
    if (!existing) return;
    if (!(await confirmAction('¿Eliminar este gasto?', 'Eliminar'))) return;
    deleteExpense.mutate(existing.id, { onSuccess: leave });
  };

  const requestError = createExpense.error ?? updateExpense.error ?? deleteExpense.error;

  return (
    <Screen
      footer={
        <>
          <ErrorNote message={formError ?? (requestError ? errorMessage(requestError) : null)} />
          <Button title={existing ? 'Guardar cambios' : 'Guardar gasto'} loading={saving} onPress={save} />
        </>
      }>
      <Stack.Screen options={{ title: existing ? 'Editar gasto' : 'Nuevo gasto' }} />

      <Field
        label="Monto en pesos"
        placeholder="0"
        value={amount === null ? '' : formatCOP(amount).slice(2)}
        onChangeText={(text) => setAmount(parseCOP(text))}
        keyboardType="number-pad"
        autoFocus={!existing}
        style={{ fontSize: 28, fontWeight: '700', minHeight: 64 }}
      />

      {group.isPersonal ? null : (
        <Section title="Pagó">
          <ChipRow>
            {group.members.map((member) => (
              <Chip
                key={member.id}
                label={member.id === group.myMemberId ? 'Yo' : member.displayName}
                selected={paidBy === member.id}
                onPress={() => setPaidBy(member.id)}
              />
            ))}
          </ChipRow>
        </Section>
      )}

      <Field
        label="Descripción (opcional)"
        placeholder="¿En qué se gastó?"
        value={description}
        onChangeText={setDescription}
        maxLength={200}
      />

      <Section title="Categoría (opcional)">
        <ChipRow>
          {CATEGORIES.map((name) => (
            <Chip
              key={name}
              label={name}
              selected={category === name}
              onPress={() => setCategory(category === name ? null : name)}
            />
          ))}
        </ChipRow>
      </Section>

      {group.isPersonal ? null : (
        <Section title="Reparto">
          {participants === null ? (
            <>
              <Txt>
                {existing
                  ? existing.splits.map((s) => `${nameOf(s.memberId)} ${formatCOP(s.amount)}`).join(' · ')
                  : group.splitMode === 'equal'
                    ? `Partes iguales entre ${group.members.length}`
                    : group.members
                        .filter((m) => m.shareBps > 0)
                        .map((m) => `${m.displayName} ${bpsToPercent(m.shareBps)}%`)
                        .join(' · ')}
              </Txt>
              <Button
                title="Cambiar reparto"
                kind="link"
                onPress={() =>
                  setParticipants(
                    existing ? existing.splits.map((s) => s.memberId) : group.members.map((m) => m.id),
                  )
                }
              />
            </>
          ) : (
            <>
              <Txt variant="small">Elige entre quiénes se reparte este gasto.</Txt>
              <ChipRow>
                {group.members.map((member) => {
                  const selected = participants.includes(member.id);
                  return (
                    <Chip
                      key={member.id}
                      label={member.displayName}
                      selected={selected}
                      onPress={() =>
                        setParticipants(
                          selected
                            ? participants.filter((p) => p !== member.id)
                            : [...participants, member.id],
                        )
                      }
                    />
                  );
                })}
              </ChipRow>
              <Button
                title={existing ? 'Dejar el reparto como estaba' : 'Usar el reparto del grupo'}
                kind="link"
                onPress={() => setParticipants(null)}
              />
            </>
          )}
        </Section>
      )}

      {existing ? (
        <>
          <Field
            label="Fecha (AAAA-MM-DD)"
            value={day}
            onChangeText={setDay}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Button title="Eliminar gasto" kind="danger" loading={deleteExpense.isPending} onPress={remove} />
        </>
      ) : (
        <Txt variant="small">La fecha se guarda automáticamente como hoy.</Txt>
      )}
    </Screen>
  );
}
