import { useWindowDimensions, type ViewStyle } from 'react-native';

// Screen-size helpers so the app looks good on phones AND laptops (web)
export const BREAKPOINT_WIDE = 900; // laptop / desktop / tablet landscape

export function useLayout() {
  const { width } = useWindowDimensions();
  return {
    width,
    isWide: width >= BREAKPOINT_WIDE,
  };
}

// Keeps content from stretching edge to edge on big screens
export function centered(maxWidth: number): ViewStyle {
  return { width: '100%', maxWidth, alignSelf: 'center' };
}
