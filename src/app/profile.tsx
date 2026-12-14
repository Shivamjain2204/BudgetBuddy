import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Avatar, Chip } from '../components/common';
import { Button, Card, Input, SectionTitle } from '../components/ui';
import { showMessage } from '../lib/alert';
import { useAppState } from '../lib/app-state';
import { useAuth } from '../lib/auth';
import { centered, useLayout } from '../lib/layout';
import { supabase } from '../lib/supabase';
import { space, useColors, useTheme, useThemedStyles, type ThemeColors, type ThemeMode } from '../lib/theme';

const THEME_OPTIONS: { mode: ThemeMode; label: string }[] = [
  { mode: 'dark', label: '🌙 Dark' },
  { mode: 'light', label: '☀️ Light' },
  { mode: 'system', label: '📱 System' },
];

export default function ProfileScreen() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { isWide } = useLayout();
  const { session } = useAuth();
  const { reloadPeople } = useAppState();
  const { mode, setMode } = useTheme();

  const savedName = (session?.user.user_metadata?.full_name as string | undefined) ?? '';
  const [name, setName] = useState(savedName);
  const [saving, setSaving] = useState(false);

  // Save the name shown to people you share with (stored on the Supabase user)
  async function handleSaveName() {
    const clean = name.trim();
    if (!clean) {
      showMessage('Enter your name', 'Type the name others should see.');
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({ data: { full_name: clean } });
      if (error) throw error;
      await reloadPeople();
      showMessage('Saved', `People you share with will now see "${clean}".`);
    } catch (e: any) {
      showMessage('Could not save name', e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={[styles.container, isWide && centered(560)]} keyboardShouldPersistTaps="handled">
        <View style={styles.top}>
          <Avatar name={savedName || 'You'} color={colors.primary} size={72} />
          <Text style={styles.name}>{savedName || 'Add your name'}</Text>
          <Text style={styles.muted}>{session?.user.email}</Text>
        </View>

        <SectionTitle>Your name</SectionTitle>
        <Card style={{ gap: space.md }}>
          <Input placeholder="e.g. Shivam" value={name} onChangeText={setName} autoCapitalize="words" />
          <Text style={styles.muted}>Shown in the greeting and to people you share a budget with.</Text>
          <Button title="Save name" onPress={handleSaveName} loading={saving} />
        </Card>

        <SectionTitle>Appearance</SectionTitle>
        <Card style={{ gap: space.md }}>
          <View style={styles.chips}>
            {THEME_OPTIONS.map((o) => (
              <Chip key={o.mode} label={o.label} selected={mode === o.mode} onPress={() => setMode(o.mode)} />
            ))}
          </View>
          <Text style={styles.muted}>"System" follows your phone's light/dark setting.</Text>
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { padding: space.lg, paddingBottom: 60 },
    top: { alignItems: 'center', gap: space.xs, paddingVertical: space.lg },
    name: { color: colors.text, fontSize: 22, fontWeight: '800', marginTop: space.sm },
    muted: { color: colors.textMuted, fontSize: 13 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  });
