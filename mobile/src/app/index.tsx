import { Redirect } from 'expo-router';
import { useApp } from '../lib/app-context';

export default function Index() {
  const { settings } = useApp();
  return <Redirect href={settings.onboarded ? '/(tabs)' : '/onboarding'} />;
}
