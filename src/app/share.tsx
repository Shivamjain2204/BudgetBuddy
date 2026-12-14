import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Avatar, EmptyState } from '../components/common';
import { Button, Card, Input, SectionTitle } from '../components/ui';
import { confirmAction, showMessage } from '../lib/alert';
import { removeBudgetMember, shareBudget } from '../lib/api';
import { useAppState } from '../lib/app-state';
import { centered, useLayout } from '../lib/layout';
import { space, useColors, useThemedStyles, type ThemeColors } from '../lib/theme';

export default function ShareScreen() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { isWide } = useLayout();
  const { selfId, people, reloadPeople } = useAppState();
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);

  const myMembers = people.filter((p) => p.owner_id === selfId);
  // Old database function doesn't send names -> migration-v3.sql hasn't been run yet
  const namesMissing = people.length > 0 && !('owner_name' in people[0]);
  const sharedWithMe = people.filter((p) => p.member_id === selfId);

  async function handleShare() {
    if (!email.includes('@')) {
      showMessage('Enter email', "Type the email your partner used to sign up in the app.");
      return;
    }
    setSaving(true);
    try {
      await shareBudget(email);
      setEmail('');
      await reloadPeople();
      showMessage('Shared 🎉', 'They can now see and add to your budget. Changes show up live for both of you.');
    } catch (e: any) {
      showMessage('Could not share', e.message);
    } finally {
      setSaving(false);
    }
  }

  function remove(ownerId: string, memberId: string, label: string, leaving: boolean) {
    confirmAction(
      leaving ? 'Leave shared budget?' : 'Stop sharing?',
      leaving ? `You will no longer see ${label}'s budget.` : `${label} will no longer see your budget.`,
      leaving ? 'Leave' : 'Remove',
      async () => {
        try {
          await removeBudgetMember(ownerId, memberId);
          await reloadPeople();
        } catch (e: any) {
          showMessage('Could not remove', e.message);
        }
      }
    );
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={[styles.container, isWide && centered(640)]} keyboardShouldPersistTaps="handled">
        <Text style={styles.intro}>
          Share your budget with a partner or roommate. You'll both see the same budget, add expenses to it, and see each
          other's changes live.
        </Text>

        {namesMissing ? (
          <Card style={{ marginBottom: space.md, borderColor: colors.warning }}>
            <Text style={[styles.muted, { color: colors.warning }]}>
              Showing emails because the database update for names isn't installed. Run supabase/migration-v3.sql in the
              Supabase SQL Editor once.
            </Text>
          </Card>
        ) : null}

        <Card style={{ gap: space.md }}>
          <Input
            label="Their email"
            placeholder="partner@example.com"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
          <Text style={styles.muted}>They need to have signed up in Budget Buddy first.</Text>
          <Button title="Share my budget" onPress={handleShare} loading={saving} />
        </Card>

        <SectionTitle>People who can see my budget</SectionTitle>
        {myMembers.length === 0 ? (
          <Card>
            <EmptyState emoji="👥" title="Not shared yet" message="Add someone above to manage money together." />
          </Card>
        ) : (
          <Card style={{ gap: space.md }}>
            {myMembers.map((p) => (
              <View key={p.member_id} style={styles.row}>
                <Avatar name={p.member_name || p.member_email} color={colors.income} size={34} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{p.member_name || p.member_email.split('@')[0]}</Text>
                  <Text style={styles.muted}>Can see and add to your budget</Text>
                </View>
                <Text style={styles.remove} onPress={() => remove(p.owner_id, p.member_id, p.member_name || p.member_email, false)}>
                  Remove
                </Text>
              </View>
            ))}
          </Card>
        )}

        {sharedWithMe.length > 0 ? (
          <>
            <SectionTitle>Budgets shared with me</SectionTitle>
            <Card style={{ gap: space.md }}>
              {sharedWithMe.map((p) => (
                <View key={p.owner_id} style={styles.row}>
                  <Avatar name={p.owner_name || p.owner_email} color={colors.income} size={34} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{p.owner_name || p.owner_email.split('@')[0]}</Text>
                    <Text style={styles.muted}>Shared their budget with you</Text>
                  </View>
                  <Text style={styles.remove} onPress={() => remove(p.owner_id, p.member_id, p.owner_name || p.owner_email, true)}>
                    Leave
                  </Text>
                </View>
              ))}
              <Text style={styles.muted}>Switch to these from the chips at the top of the Home tab.</Text>
            </Card>
          </>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  container: { padding: space.lg, paddingBottom: 60 },
  intro: { color: colors.textMuted, fontSize: 14, marginBottom: space.md, lineHeight: 20 },
  muted: { color: colors.textMuted, fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  name: { color: colors.text, fontSize: 15, fontWeight: '700' },
  remove: { color: colors.danger, fontWeight: '700', paddingLeft: space.md },
});
