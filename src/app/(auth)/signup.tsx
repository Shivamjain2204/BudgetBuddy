import { Link, router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Input } from '../../components/ui';
import { supabase } from '../../lib/supabase';
import { centered, useLayout } from '../../lib/layout';
import { space, useThemedStyles, type ThemeColors } from '../../lib/theme';
import { showMessage } from '../../lib/alert';

export default function SignupScreen() {
  const styles = useThemedStyles(makeStyles);
  const { isWide } = useLayout();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSignup() {
    if (!name || !email || !password) {
      showMessage('Missing details', 'Please fill in all the fields.');
      return;
    }
    if (password.length < 6) {
      showMessage('Weak password', 'Password should be at least 6 characters.');
      return;
    }

    setLoading(true);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: name.trim() } },
    });
    setLoading(false);

    if (error) {
      showMessage('Sign up failed', error.message);
      return;
    }

    // If "Confirm email" is ON in Supabase, there is no session yet.
    if (!data.session) {
      showMessage('Check your email', 'We sent you a confirmation link. Confirm it, then log in.');
      router.replace('/login');
    }
    // If it is OFF, the user is logged in right away and the layout redirects to the app.
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={[styles.container, isWide && centered(440)]} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <Text style={styles.title}>Create account</Text>
            <Text style={styles.subtitle}>Start managing your money in a minute</Text>
          </View>

          <View style={{ gap: space.md }}>
            <Input label="Name" placeholder="Your name" value={name} onChangeText={setName} />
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
              placeholder="At least 6 characters"
              secureTextEntry
              autoComplete="new-password"
              value={password}
              onChangeText={setPassword}
            />
            <Button title="Sign up" onPress={handleSignup} loading={loading} style={{ marginTop: space.sm }} />
          </View>

          <View style={styles.footer}>
            <Text style={styles.muted}>Already have an account? </Text>
            <Link href="/login" style={styles.link}>
              Log in
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { flexGrow: 1, padding: space.xl, justifyContent: 'center' },
  header: { marginBottom: space.xl },
  title: { color: colors.text, fontSize: 28, fontWeight: '800' },
  subtitle: { color: colors.textMuted, fontSize: 15, marginTop: space.xs },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: space.xl },
  muted: { color: colors.textMuted, fontSize: 15 },
  link: { color: colors.primary, fontSize: 15, fontWeight: '700' },
});
