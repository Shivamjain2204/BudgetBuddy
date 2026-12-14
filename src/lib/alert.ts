import { Alert, Platform } from 'react-native';

// React Native's Alert does nothing in the browser,
// so on web we use the browser's own alert / confirm boxes instead.
const browser = globalThis as unknown as {
  alert: (msg: string) => void;
  confirm: (msg: string) => boolean;
};

export function showMessage(title: string, message?: string) {
  if (Platform.OS === 'web') {
    browser.alert(message ? `${title}\n\n${message}` : title);
  } else {
    Alert.alert(title, message);
  }
}

export function confirmAction(title: string, message: string, confirmText: string, onConfirm: () => void) {
  if (Platform.OS === 'web') {
    if (browser.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: confirmText, style: 'destructive', onPress: onConfirm },
  ]);
}
