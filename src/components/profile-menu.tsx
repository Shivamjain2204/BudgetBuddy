import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { confirmAction } from '../lib/alert';
import { useAppState } from '../lib/app-state';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { radius, space, useColors, useThemedStyles, type ThemeColors } from '../lib/theme';
import { Avatar } from './common';

// Round avatar in the top-right corner. Tap it to open the account menu.
export function ProfileMenu() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { session } = useAuth();
  const { ownerId, selfId } = useAppState();
  const [open, setOpen] = useState(false);

  const name = (session?.user.user_metadata?.full_name as string | undefined)?.trim() || 'You';
  const email = session?.user.email ?? '';

  function go(path: '/profile' | '/share' | '/recurring') {
    setOpen(false);
    router.push(path);
  }

  function logout() {
    setOpen(false);
    confirmAction('Log out?', 'You can log back in any time with your email and password.', 'Log out', () => {
      supabase.auth.signOut();
    });
  }

  return (
    <>
      <Pressable onPress={() => setOpen(true)} hitSlop={8} style={({ pressed }) => [styles.button, pressed && { opacity: 0.7 }]}>
        <Avatar name={name} color={colors.primary} size={34} />
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.menu} onPress={() => {}}>
            {/* Who is logged in */}
            <View style={styles.header}>
              <Avatar name={name} color={colors.primary} size={42} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.name} numberOfLines={1}>
                  {name}
                </Text>
                <Text style={styles.email} numberOfLines={1}>
                  {email}
                </Text>
              </View>
            </View>

            <MenuItem icon="👤" label="Profile & settings" onPress={() => go('/profile')} styles={styles} />
            {ownerId === selfId ? <MenuItem icon="👥" label="Share budget" onPress={() => go('/share')} styles={styles} /> : null}
            <MenuItem icon="🔁" label="Recurring payments" onPress={() => go('/recurring')} styles={styles} />

            <View style={styles.divider} />
            <MenuItem icon="🚪" label="Log out" onPress={logout} styles={styles} danger />
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

function MenuItem({
  icon,
  label,
  onPress,
  styles,
  danger,
}: {
  icon: string;
  label: string;
  onPress: () => void;
  styles: ReturnType<typeof makeStyles>;
  danger?: boolean;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed, hovered }: any) => [styles.item, (pressed || hovered) && styles.itemActive]}>
      <Text style={styles.itemIcon}>{icon}</Text>
      <Text style={[styles.itemText, danger && styles.danger]}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    button: { marginRight: space.md },
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
    menu: {
      position: 'absolute',
      top: 56,
      right: space.md,
      width: 270,
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      paddingVertical: space.sm,
      shadowColor: '#000',
      shadowOpacity: 0.25,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 8 },
      elevation: 10,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      paddingHorizontal: space.lg,
      paddingVertical: space.md,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      marginBottom: space.xs,
    },
    name: { color: colors.text, fontSize: 16, fontWeight: '800' },
    email: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
    item: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
    itemActive: { backgroundColor: colors.cardAlt },
    itemIcon: { fontSize: 18, width: 24, textAlign: 'center' },
    itemText: { color: colors.text, fontSize: 15, fontWeight: '600' },
    danger: { color: colors.danger },
    divider: { height: 1, backgroundColor: colors.border, marginVertical: space.xs },
  });
