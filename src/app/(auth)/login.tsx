import { Link } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Logo } from '../../components/logo';
import { Button, Input } from '../../components/ui';
import { supabase } from '../../lib/supabase';
import { centered, useLayout } from '../../lib/layout';
import { space, useThemedStyles, type ThemeColors } from '../../lib/theme';
import { showMessage } from '../../lib/alert';

export default function LoginScreen() {
  const styles = useThemedStyles(makeStyles);
  const { isWide } = useLayout();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    if (!email || !password) {
      showMessage('Missing details', 'Please enter your email and password.');
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setLoading(false);
    if (error) showMessage('Login failed', error.message);
    // On success, the auth listener updates the session and the layout redirects to the app.
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.container, isWide && centered(440)]}>
        <View style={styles.header}>
          <Logo size={72} />
          <Text style={styles.title}>Budget Buddy</Text>
          <Text style={styles.subtitle}>Log in to track your monthly budget</Text>
        </View>

        <View style={{ gap: space.md }}>
          <Input
            label="Email"
            placeholder="you@example.com"
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            value={email}
            onChangeText={setEmail}
          />
          <Input
            label="Password"
            placeholder="Your password"
            secureTextEntry
            autoComplete="password"
            value={password}
            onChangeText={setPassword}
          />
          <Button title="Log in" onPress={handleLogin} loading={loading} style={{ marginTop: space.sm }} />
        </View>

        <View style={styles.footer}>
          <Text style={styles.muted}>New here? </Text>
          <Link href="/signup" style={styles.link}>
            Create an account
          </Link>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { flex: 1, padding: space.xl, justifyContent: 'center' },
  header: { alignItems: 'center', marginBottom: space.xl * 1.5 },
  logo: { fontSize: 56 },
  title: { color: colors.text, fontSize: 30, fontWeight: '800', marginTop: space.sm },
  subtitle: { color: colors.textMuted, fontSize: 15, marginTop: space.xs },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: space.xl },
  muted: { color: colors.textMuted, fontSize: 15 },
  link: { color: colors.primary, fontSize: 15, fontWeight: '700' },
});
