/**
 * Whether the type is large enough that things side by side must stack.
 *
 * iOS's ordinary text sizes stop at 1.35x and its five accessibility sizes start
 * at 1.64x, so anywhere between separates the two.
 */
import { useWindowDimensions } from 'react-native';

export const LARGE_TYPE_FROM = 1.5;

export function useIsLargeType(): boolean {
  return useWindowDimensions().fontScale >= LARGE_TYPE_FROM;
}
