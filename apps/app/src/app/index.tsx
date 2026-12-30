import { router, Stack } from 'expo-router';
import { useEffect } from 'react';
import { formatCOP } from '@gastos/shared';
import { errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PENDING_INVITE_KEY } from '@/lib/invites';
import { useGroups } from '@/lib/queries';
import { storage } from '@/lib/storage';
import { Balance, Button, ErrorNote, Loading, PressableCard, Row, Screen, Txt } from '@/ui';

export default function Home() {
  const auth = useAuth();
  const groups = useGroups();

  // Someone who opened an invite link before signing in lands here afterwards; send them on to it.
  useEffect(() => {
    void storage.get(PENDING_INVITE_KEY).then((token) => {
      if (!token) return;
      void storage.remove(PENDING_INVITE_KEY);
      router.push(`/join/${token}`);
    });
  }, []);

  if (groups.isPending) return <Loading />;

  return (
    <Screen
      onRefresh={() => void groups.refetch()}
      refreshing={groups.isRefetching}
      footer={<Button title="Nuevo grupo" onPress={() => router.push('/groups/new')} />}>
      <Stack.Screen
        options={{ headerRight: () => <Button title="Salir" kind="link" onPress={() => void auth.signOut()} /> }}
      />
      <ErrorNote message={groups.error ? errorMessage(groups.error) : null} />
      {groups.data?.map((group) => (
        <PressableCard key={group.id} onPress={() => router.push(`/groups/${group.id}`)}>
          <Row>
            <Txt variant="heading">{group.name}</Txt>
            <Txt variant="heading">{formatCOP(group.total)}</Txt>
          </Row>
          {group.isPersonal ? (
            <Txt variant="small">Solo tú</Txt>
          ) : (
            <Row>
              <Txt variant="small">{group.memberCount} personas</Txt>
              <Balance amount={group.myBalance} />
            </Row>
          )}
        </PressableCard>
      ))}
    </Screen>
  );
}
