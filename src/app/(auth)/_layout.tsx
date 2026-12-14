import { Redirect, Stack } from 'expo-router';
import { Loading } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { useColors } from '../../lib/theme';

export default function AuthLayout() {
  const colors = useColors();
  const { session, loading } = useAuth();
  if (loading) return <Loading />;
  // Already logged in? Go straight to the app.
  if (session) return <Redirect href="/" />;

  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />;
}
