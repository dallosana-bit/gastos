import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useConfig } from '@/lib/queries';
import { Button, ErrorNote, Field, Screen, Section, space, Txt } from '@/ui';

export default function SignIn() {
  const auth = useAuth();
  const config = useConfig();
  // After Google, the API sends the browser back here with ?code= (or ?error=).
  const { code, error: returnedError } = useLocalSearchParams<{ code?: string; error?: string }>();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    returnedError ? 'No se pudo iniciar sesión con Google' : null,
  );

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (code) void run(() => auth.exchangeCode(code));
    // Only when a new code arrives; `auth` changes identity on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  return (
    <Screen>
      <View style={{ gap: space.sm, paddingTop: space.xxl * 2 }}>
        <Txt variant="title">Gastos</Txt>
        <Txt tone="muted">Lleva tus gastos y compártelos con quien quieras.</Txt>
      </View>

      {config.data?.google ? (
        <Button title="Continuar con Google" loading={busy} onPress={() => run(auth.signInWithGoogle)} />
      ) : null}

      {config.data?.devLogin ? (
        <Section title="Acceso de desarrollo">
          <Txt variant="small">
            Solo existe mientras la API usa la base de datos local. Entra con cualquier nombre.
          </Txt>
          <Field
            label="Nombre"
            value={name}
            onChangeText={setName}
            autoCapitalize="words"
            returnKeyType="go"
            onSubmitEditing={() => name.trim() && run(() => auth.devSignIn(name.trim()))}
          />
          <Button
            title="Entrar"
            kind={config.data.google ? 'secondary' : 'primary'}
            disabled={!name.trim()}
            loading={busy}
            onPress={() => run(() => auth.devSignIn(name.trim()))}
          />
        </Section>
      ) : null}

      {config.data && !config.data.google && !config.data.devLogin ? (
        <Txt tone="muted">El inicio de sesión todavía no está configurado en el servidor.</Txt>
      ) : null}
      <ErrorNote message={error ?? (config.error ? errorMessage(config.error) : null)} />
    </Screen>
  );
}
