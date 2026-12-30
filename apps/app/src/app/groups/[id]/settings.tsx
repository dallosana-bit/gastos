import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { FULL_SHARE_BPS, type GroupDetail, type SplitMode } from '@gastos/shared';
import { errorMessage } from '@/lib/api';
import { bpsToPercent, percentToBps } from '@/lib/format';
import { inviteLink } from '@/lib/invites';
import {
  useAddMember,
  useCreateInvite,
  useGroup,
  useRemoveMember,
  useUpdateGroup,
} from '@/lib/queries';
import {
  Button,
  Card,
  Chip,
  ChipRow,
  confirmAction,
  ErrorNote,
  Field,
  Loading,
  Row,
  Screen,
  Section,
  space,
  Txt,
} from '@/ui';

export default function GroupSettingsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const group = useGroup(id);

  if (group.isPending) return <Loading />;
  if (!group.data) {
    return (
      <Screen>
        <ErrorNote message={errorMessage(group.error)} />
      </Screen>
    );
  }
  return (
    <Screen>
      <NameSection group={group.data} />
      {group.data.isPersonal ? (
        <Txt tone="muted">Este es tu grupo personal: solo tú lo ves y no se reparte con nadie.</Txt>
      ) : (
        <>
          {/* Remount when the member list changes, so the percentage fields always list everyone. */}
          <SharesSection key={group.data.members.map((m) => m.id).join()} group={group.data} />
          <MembersSection group={group.data} />
          <InviteSection groupId={group.data.id} />
        </>
      )}
    </Screen>
  );
}

function NameSection({ group }: { group: GroupDetail }) {
  const [name, setName] = useState(group.name);
  const updateGroup = useUpdateGroup(group.id);
  const changed = name.trim() !== group.name && name.trim().length > 0;
  return (
    <Section>
      <Field label="Nombre" value={name} onChangeText={setName} maxLength={60} />
      {changed ? (
        <Button
          title="Guardar nombre"
          kind="secondary"
          loading={updateGroup.isPending}
          onPress={() => updateGroup.mutate({ name: name.trim() })}
        />
      ) : null}
      <ErrorNote message={updateGroup.error ? errorMessage(updateGroup.error) : null} />
    </Section>
  );
}

/** How new expenses are divided: equal parts, or a percentage per member. */
function SharesSection({ group }: { group: GroupDetail }) {
  const [mode, setMode] = useState<SplitMode>(group.splitMode);
  const [percents, setPercents] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      group.members.map((m) => [m.id, group.splitMode === 'custom' ? bpsToPercent(m.shareBps) : '']),
    ),
  );
  const updateGroup = useUpdateGroup(group.id);

  const shares = group.members.map((m) => ({
    memberId: m.id,
    shareBps: percentToBps(percents[m.id] || '0'),
  }));
  const valid = shares.every((s) => s.shareBps !== null);
  const totalBps = shares.reduce((sum, s) => sum + (s.shareBps ?? 0), 0);
  const unchanged =
    mode === group.splitMode &&
    (mode === 'equal' || group.members.every((m, i) => shares[i]?.shareBps === m.shareBps));

  const save = () => {
    if (mode === 'equal') return updateGroup.mutate({ splitMode: 'equal' });
    updateGroup.mutate({
      splitMode: 'custom',
      shares: shares.map((s) => ({ memberId: s.memberId, shareBps: s.shareBps ?? 0 })),
    });
  };

  return (
    <Section title="Reparto de los gastos">
      <ChipRow>
        <Chip label="Partes iguales" selected={mode === 'equal'} onPress={() => setMode('equal')} />
        <Chip label="Porcentajes" selected={mode === 'custom'} onPress={() => setMode('custom')} />
      </ChipRow>

      {mode === 'equal' ? (
        <Txt variant="small">Cada gasto nuevo se divide por igual entre todos los miembros.</Txt>
      ) : (
        <Card>
          {group.members.map((member) => (
            <Row key={member.id}>
              <Txt style={{ flexShrink: 1 }}>{member.displayName}</Txt>
              <View style={{ width: 110 }}>
                <Field
                  label="%"
                  placeholder="0"
                  value={percents[member.id] ?? ''}
                  onChangeText={(text) => setPercents({ ...percents, [member.id]: text })}
                  keyboardType="decimal-pad"
                  style={{ textAlign: 'right' }}
                />
              </View>
            </Row>
          ))}
          <Row style={{ paddingTop: space.sm }}>
            <Txt variant="small">Total</Txt>
            <Txt tone={valid && totalBps === FULL_SHARE_BPS ? 'positive' : 'negative'}>
              {valid ? `${bpsToPercent(totalBps)}%` : 'Porcentaje inválido'}
            </Txt>
          </Row>
          {valid && totalBps !== FULL_SHARE_BPS ? (
            <Txt variant="small" tone="negative">
              Los porcentajes deben sumar 100%.
            </Txt>
          ) : null}
        </Card>
      )}

      <Txt variant="small">Cambiar el reparto solo afecta los gastos nuevos; los anteriores no se tocan.</Txt>
      {unchanged ? null : (
        <Button
          title="Guardar reparto"
          disabled={mode === 'custom' && (!valid || totalBps !== FULL_SHARE_BPS)}
          loading={updateGroup.isPending}
          onPress={save}
        />
      )}
      <ErrorNote message={updateGroup.error ? errorMessage(updateGroup.error) : null} />
    </Section>
  );
}

function MembersSection({ group }: { group: GroupDetail }) {
  const [name, setName] = useState('');
  const addMember = useAddMember(group.id);
  const removeMember = useRemoveMember(group.id);

  const add = () => {
    if (!name.trim()) return;
    addMember.mutate(name.trim(), { onSuccess: () => setName('') });
  };
  const remove = async (memberId: string, displayName: string) => {
    if (await confirmAction(`¿Quitar a ${displayName} del grupo?`, 'Quitar')) removeMember.mutate(memberId);
  };
  const error = addMember.error ?? removeMember.error;

  return (
    <Section title="Miembros">
      <Card>
        {group.members.map((member) => (
          <Row key={member.id}>
            <View style={{ flexShrink: 1 }}>
              <Txt>{member.displayName}</Txt>
              <Txt variant="small">
                {member.id === group.myMemberId
                  ? 'Tú'
                  : member.userId
                    ? 'Con cuenta'
                    : 'Aún no se ha unido'}
              </Txt>
            </View>
            {member.id === group.myMemberId ? null : (
              <Button
                title="Quitar"
                kind="link"
                onPress={() => void remove(member.id, member.displayName)}
              />
            )}
          </Row>
        ))}
      </Card>
      <Field
        label="Agregar a alguien por nombre"
        placeholder="Papá, Caro…"
        value={name}
        onChangeText={setName}
        returnKeyType="done"
        onSubmitEditing={add}
      />
      <Txt variant="small">
        Puedes incluir a alguien en los gastos antes de que tenga la app. Cuando se una con el enlace de
        invitación, podrá tomar ese lugar.
      </Txt>
      <Button
        title="Agregar"
        kind="secondary"
        disabled={!name.trim()}
        loading={addMember.isPending}
        onPress={add}
      />
      <ErrorNote message={error ? errorMessage(error) : null} />
    </Section>
  );
}

function InviteSection({ groupId }: { groupId: string }) {
  const createInvite = useCreateInvite(groupId);
  const [copied, setCopied] = useState(false);
  const link = createInvite.data ? inviteLink(createInvite.data.token) : null;

  const copy = async () => {
    if (!link) return;
    await Clipboard.setStringAsync(link);
    setCopied(true);
  };

  return (
    <Section title="Invitar">
      {link ? (
        <Card>
          <Txt selectable>{link}</Txt>
          <Txt variant="small">Sirve durante 7 días y lo pueden usar varias personas.</Txt>
          <Button title={copied ? 'Copiado' : 'Copiar enlace'} kind="secondary" onPress={() => void copy()} />
        </Card>
      ) : (
        <Button
          title="Crear enlace de invitación"
          kind="secondary"
          loading={createInvite.isPending}
          onPress={() => {
            setCopied(false);
            createInvite.mutate();
          }}
        />
      )}
      <ErrorNote message={createInvite.error ? errorMessage(createInvite.error) : null} />
    </Section>
  );
}
