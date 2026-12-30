import { useLocalSearchParams } from 'expo-router';
import { formatCOP } from '@gastos/shared';
import { errorMessage } from '@/lib/api';
import { formatDay } from '@/lib/format';
import { useCreateSettlement, useDeleteSettlement, useGroup, useSettlements } from '@/lib/queries';
import { Button, Card, confirmAction, ErrorNote, Loading, Row, Screen, Section, Txt } from '@/ui';

export default function SettleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const group = useGroup(id);
  const settlements = useSettlements(id);
  const createSettlement = useCreateSettlement(id);
  const deleteSettlement = useDeleteSettlement();

  if (group.isPending) return <Loading />;
  if (!group.data) {
    return (
      <Screen>
        <ErrorNote message={errorMessage(group.error)} />
      </Screen>
    );
  }
  const data = group.data;
  const nameOf = (memberId: string) => data.members.find((m) => m.id === memberId)?.displayName ?? '—';
  const error = createSettlement.error ?? deleteSettlement.error;

  const undo = async (settlementId: string) => {
    if (await confirmAction('¿Deshacer este pago?', 'Deshacer')) deleteSettlement.mutate(settlementId);
  };

  return (
    <Screen>
      <Section title="Pagos pendientes">
        {data.transfers.length === 0 ? <Txt tone="muted">Todos están al día.</Txt> : null}
        {data.transfers.map((transfer) => (
          <Card key={`${transfer.fromMemberId}-${transfer.toMemberId}`}>
            <Txt>
              {nameOf(transfer.fromMemberId)} le paga a {nameOf(transfer.toMemberId)}
            </Txt>
            <Txt variant="heading">{formatCOP(transfer.amount)}</Txt>
            <Button
              title="Registrar pago"
              kind="secondary"
              loading={createSettlement.isPending && createSettlement.variables === transfer}
              onPress={() => createSettlement.mutate(transfer)}
            />
          </Card>
        ))}
        <Txt variant="small">
          Registra un pago cuando ya se hizo por fuera de la app (efectivo, transferencia…).
        </Txt>
        <ErrorNote message={error ? errorMessage(error) : null} />
      </Section>

      {settlements.data && settlements.data.length > 0 ? (
        <Section title="Pagos registrados">
          {settlements.data.map((settlement) => (
            <Card key={settlement.id}>
              <Row>
                <Txt style={{ flexShrink: 1 }}>
                  {nameOf(settlement.fromMemberId)} → {nameOf(settlement.toMemberId)}
                </Txt>
                <Txt variant="heading">{formatCOP(settlement.amount)}</Txt>
              </Row>
              <Row>
                <Txt variant="small">{formatDay(settlement.date)}</Txt>
                <Button title="Deshacer" kind="link" onPress={() => void undo(settlement.id)} />
              </Row>
            </Card>
          ))}
        </Section>
      ) : null}
    </Screen>
  );
}
