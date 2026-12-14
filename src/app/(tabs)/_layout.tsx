import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { Text } from 'react-native';
import { LogoWordmark } from '../../components/logo';
import { ProfileMenu } from '../../components/profile-menu';
import { Loading } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { useLayout } from '../../lib/layout';
import { useColors } from '../../lib/theme';

function TabIcon({ emoji, focused }: { emoji: string; focused: boolean }) {
  return <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.5 }}>{emoji}</Text>;
}

export default function TabsLayout() {
  const colors = useColors();
  const { isWide } = useLayout();
  const { session, loading } = useAuth();
  if (loading) return <Loading />;
  // Not logged in? Send to login.
  if (!session) return <Redirect href="/login" />;

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        headerRight: () => <ProfileMenu />, // avatar menu in the top-right corner
        // Phones: tabs at the bottom. Laptops: a sidebar on the left.
        tabBarPosition: isWide ? 'left' : 'bottom',
        tabBarVariant: isWide ? 'material' : 'uikit',
        tabBarLabelPosition: isWide ? 'beside-icon' : 'below-icon',
        tabBarStyle: isWide
          ? { backgroundColor: colors.card, borderRightColor: colors.border, width: 220, paddingTop: 16 }
          : { backgroundColor: colors.card, borderTopColor: colors.border },
        tabBarItemStyle: isWide ? { justifyContent: 'flex-start', paddingHorizontal: 16, height: 52 } : undefined,
        tabBarLabelStyle: isWide ? { fontSize: 15, fontWeight: '600', marginLeft: 12 } : undefined,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          headerTitle: () => <LogoWordmark />,
          tabBarIcon: ({ focused }) => <TabIcon emoji="🏠" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="transactions"
        options={{ title: 'Transactions', tabBarIcon: ({ focused }) => <TabIcon emoji="🧾" focused={focused} /> }}
      />
      <Tabs.Screen
        name="budget"
        options={{ title: 'Budget', tabBarIcon: ({ focused }) => <TabIcon emoji="🎯" focused={focused} /> }}
      />
    </Tabs>
  );
}
