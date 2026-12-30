import { router } from 'expo-router';
import { useState } from 'react';
import { errorMessage } from '@/lib/api';
import { useCreateGroup } from '@/lib/queries';
import { Button, ErrorNote, Field, Screen, Txt } from '@/ui';

export default function NewGroup() {
  const [name, setName] = useState('');
  const createGroup = useCreateGroup();

  const submit = () => {
    if (!name.trim()) return;
    createGroup.mutate(name.trim(), {
      // Replace, so going back from the new group returns to the list and not to this form.
      onSuccess: (group) => router.replace(`/groups/${group.id}`),
    });
  };

  return (
    <Screen>
      <Field
        label="Nombre del grupo"
        placeholder="Viaje a Cartagena, Casa…"
        value={name}
        onChangeText={setName}
        autoFocus
        returnKeyType="done"
        onSubmitEditing={submit}
      />
      <Txt variant="small">Después podrás invitar personas y definir cómo se reparten los gastos.</Txt>
      <ErrorNote message={createGroup.error ? errorMessage(createGroup.error) : null} />
      <Button title="Crear grupo" disabled={!name.trim()} loading={createGroup.isPending} onPress={submit} />
    </Screen>
  );
}
