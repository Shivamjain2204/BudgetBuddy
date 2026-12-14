import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AppStateProvider } from '../lib/app-state';
import { AuthProvider } from '../lib/auth';
import { ThemeProvider, useTheme } from '../lib/theme';

export default function RootLayout() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppStateProvider>
          <AppStack />
        </AppStateProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

function AppStack() {
  const { colors, isDark } = useTheme();
  const pageHeader = {
    headerShown: true,
    headerStyle: { backgroundColor: colors.card },
    headerTintColor: colors.text,
  };

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="add-expense" options={{ ...pageHeader, presentation: 'modal', title: 'Add expense' }} />
        <Stack.Screen name="recurring" options={{ ...pageHeader, title: 'Recurring payments' }} />
        <Stack.Screen name="share" options={{ ...pageHeader, title: 'Share budget' }} />
        <Stack.Screen name="profile" options={{ ...pageHeader, title: 'Profile & settings' }} />
      </Stack>
    </>
  );
}
