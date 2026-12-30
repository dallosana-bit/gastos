import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PENDING_INVITE_KEY } from '@/lib/invites';
import { useAcceptInvite, useInvitePreview } from '@/lib/queries';
import { storage } from '@/lib/storage';
import { Button, Chip, ChipRow, ErrorNote, Loading, Screen, Section, Txt } from '@/ui';

/** Where an invite link lands. Works signed out too: it remembers the invite and sends you to sign in. */
export default function JoinScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { state } = useAuth();
  const signedIn = state.status === 'signedIn';
  const invite = useInvitePreview(token, signedIn);
  const accept = useAcceptInvite(token);
  // undefined = join as a new member; otherwise the placeholder being claimed.
  const [claim, setClaim] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!signedIn) void storage.set(PENDING_INVITE_KEY, token);
  }, [signedIn, token]);

  if (!signedIn) {
    return (
      <Screen>
        <Txt variant="title">Te invitaron a un grupo</Txt>
        <Txt tone="muted">Inicia sesión para ver la invitación y unirte.</Txt>
        <Button title="Iniciar sesión" onPress={() => router.replace('/sign-in')} />
      </Screen>
    );
  }
  if (invite.isPending) return <Loading />;
  if (!invite.data) {
    return (
      <Screen>
        <ErrorNote message={errorMessage(invite.error)} />
        <Button title="Ir al inicio" kind="secondary" onPress={() => router.replace('/')} />
      </Screen>
    );
  }

  const { groupId, groupName, placeholders, alreadyMember } = invite.data;
  const open = () => router.replace(`/groups/${groupId}`);

  if (alreadyMember) {
    return (
      <Screen>
        <Txt variant="title">{groupName}</Txt>
        <Txt tone="muted">Ya haces parte de este grupo.</Txt>
        <Button title="Abrir grupo" onPress={open} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Txt variant="title">{groupName}</Txt>
      <Txt tone="muted">Te invitaron a compartir los gastos de este grupo.</Txt>

      {placeholders.length > 0 ? (
        <Section title="¿Ya estás en la lista?">
          <Txt variant="small">
            Si alguien te agregó por nombre, elígelo para quedarte con los gastos que ya tiene.
          </Txt>
          <ChipRow>
            {placeholders.map((p) => (
              <Chip key={p.id} label={p.displayName} selected={claim === p.id} onPress={() => setClaim(p.id)} />
            ))}
            <Chip label="Soy alguien nuevo" selected={claim === undefined} onPress={() => setClaim(undefined)} />
          </ChipRow>
        </Section>
      ) : null}

      <ErrorNote message={accept.error ? errorMessage(accept.error) : null} />
      <Button
        title="Unirme al grupo"
        loading={accept.isPending}
        onPress={() => accept.mutate(claim, { onSuccess: open })}
      />
    </Screen>
  );
}
