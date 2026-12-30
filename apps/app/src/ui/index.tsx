import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatCOP } from '@gastos/shared';
import { MAX_WIDTH, radius, space, useTheme } from './theme';

export { space, useTheme } from './theme';

/** Page wrapper: themed background, scrolling, and a centred column on wide screens. */
export function Screen({
  children,
  onRefresh,
  refreshing = false,
  footer,
}: {
  children: ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
  /** Stays pinned under the scrolling content, for the screen's main action. */
  footer?: ReactNode;
}) {
  const theme = useTheme();
  return (
    <SafeAreaView edges={['bottom']} style={[styles.fill, { backgroundColor: theme.background }]}>
      <ScrollView
        style={styles.fill}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined
        }>
        <View style={styles.column}>{children}</View>
      </ScrollView>
      {footer ? (
        <View style={[styles.footer, { borderTopColor: theme.border }]}>
          <View style={styles.footerColumn}>{footer}</View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

type TxtProps = TextProps & {
  variant?: 'title' | 'heading' | 'body' | 'small' | 'label';
  tone?: 'text' | 'muted' | 'positive' | 'negative' | 'accent';
};

export function Txt({ variant = 'body', tone, style, ...rest }: TxtProps) {
  const theme = useTheme();
  const color = theme[tone ?? (variant === 'small' || variant === 'label' ? 'muted' : 'text')];
  return <Text style={[textStyles[variant], { color }, style]} {...rest} />;
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }, style]}>
      {children}
    </View>
  );
}

/** A card you can press, used for list rows that open something. */
export function PressableCard({ children, onPress }: { children: ReactNode; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: theme.card, borderColor: theme.border, opacity: pressed ? 0.7 : 1 },
      ]}>
      {children}
    </Pressable>
  );
}

export function Button({
  title,
  onPress,
  kind = 'primary',
  disabled = false,
  loading = false,
}: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger' | 'link';
  disabled?: boolean;
  loading?: boolean;
}) {
  const theme = useTheme();
  const inactive = disabled || loading;
  const background = kind === 'primary' ? theme.accent : kind === 'link' ? 'transparent' : theme.chip;
  const color =
    kind === 'primary' ? theme.onAccent : kind === 'danger' ? theme.negative : kind === 'link' ? theme.accent : theme.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive }}
      style={({ pressed }) => [
        kind === 'link' ? styles.linkButton : styles.button,
        { backgroundColor: background, opacity: inactive ? 0.45 : pressed ? 0.8 : 1 },
      ]}>
      {loading ? (
        <ActivityIndicator color={color} />
      ) : (
        <Text style={[styles.buttonText, { color }]}>{title}</Text>
      )}
    </Pressable>
  );
}

export function Field({ label, style, ...rest }: TextInputProps & { label: string }) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <Txt variant="label">{label}</Txt>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={theme.muted}
        style={[
          styles.input,
          { color: theme.text, backgroundColor: theme.card, borderColor: theme.border },
          style,
        ]}
        {...rest}
      />
    </View>
  );
}

/** A pill you tap to choose between a few options. */
export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[styles.chip, { backgroundColor: selected ? theme.accent : theme.chip }]}>
      <Text style={[styles.chipText, { color: selected ? theme.onAccent : theme.text }]}>{label}</Text>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return <View style={styles.chipRow}>{children}</View>;
}

export function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      {title ? <Txt variant="label">{title}</Txt> : null}
      {children}
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.row, style]}>{children}</View>;
}

/** A balance in words and colour: owed to you, owed by you, or even. */
export function Balance({ amount }: { amount: number }) {
  if (amount > 0) return <Txt tone="positive">Te deben {formatCOP(amount)}</Txt>;
  if (amount < 0) return <Txt tone="negative">Debes {formatCOP(-amount)}</Txt>;
  return <Txt tone="muted">Estás al día</Txt>;
}

export function ErrorNote({ message }: { message: string | null | undefined }) {
  return message ? <Txt tone="negative">{message}</Txt> : null;
}

export function Loading() {
  const theme = useTheme();
  return (
    <View style={[styles.fill, styles.centered, { backgroundColor: theme.background }]}>
      <ActivityIndicator color={theme.accent} />
    </View>
  );
}

/** Asks before something that cannot be undone. Alert has no web version, so the browser uses its own dialog. */
export function confirmAction(message: string, confirmLabel: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(message));
  return new Promise((resolve) => {
    Alert.alert(message, undefined, [
      { text: 'Cancelar', style: 'cancel', onPress: () => resolve(false) },
      { text: confirmLabel, style: 'destructive', onPress: () => resolve(true) },
    ]);
  });
}

const textStyles = StyleSheet.create({
  title: { fontSize: 30, lineHeight: 36, fontWeight: '700' },
  heading: { fontSize: 19, lineHeight: 26, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 22 },
  small: { fontSize: 14, lineHeight: 19 },
  label: { fontSize: 13, lineHeight: 18, fontWeight: '600', letterSpacing: 0.4, textTransform: 'uppercase' },
});

const styles = StyleSheet.create({
  fill: { flex: 1 },
  centered: { alignItems: 'center', justifyContent: 'center' },
  scroll: { flexGrow: 1, alignItems: 'center', padding: space.lg },
  column: { width: '100%', maxWidth: MAX_WIDTH, gap: space.lg },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, padding: space.lg, alignItems: 'center' },
  footerColumn: { width: '100%', maxWidth: MAX_WIDTH, gap: space.sm },
  card: { borderWidth: 1, borderRadius: radius.md, padding: space.lg, gap: space.xs },
  button: {
    minHeight: 48,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkButton: { minHeight: 40, paddingHorizontal: space.sm, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 16, fontWeight: '600' },
  field: { gap: space.xs },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    fontSize: 16,
  },
  chip: { minHeight: 40, borderRadius: radius.pill, paddingHorizontal: space.lg, justifyContent: 'center' },
  chipText: { fontSize: 15, fontWeight: '500' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  section: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
});
