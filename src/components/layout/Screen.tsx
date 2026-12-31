/**
 * Screen — safe-area-aware container with the app background.
 *
 * Every screen composes this so the black background, the insets, the margins
 * and the section hue are consistent. `section` decides which hue everything
 * inside it takes on.
 *
 * TWO MARGINS. The four tab screens keep a tenth of the width clear on each
 * side. Screens pushed on top of them are mostly text and keep the system's own
 * 16, which is where the navigation bar above them puts its title.
 */
import React, { createContext, useContext } from 'react';
import { ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import {
  SectionProvider,
  colors,
  spacing,
  type SectionName,
} from '../../theme';
import { useIsLargeType } from '../../utils/largeType';
import { wp } from '../../utils/proportions';

/** The margin in force, for anything that has to reach past it. */
const MarginContext = createContext(0);

type ScreenProps = {
  children: React.ReactNode;
  /** Whose hue this screen wears. Settings and setup screens are neutral. */
  section?: SectionName;
  /** Which safe-area edges to pad. Defaults to all. */
  edges?: readonly Edge[];
  /** The tab screens' margin. */
  wide?: boolean;
  style?: ViewStyle;
};

export function Screen({
  children,
  section = 'neutral',
  edges = ['top', 'left', 'right', 'bottom'],
  wide = false,
  style,
}: ScreenProps) {
  // At the accessibility sizes the words need the width more than the edges do.
  const isWide = !useIsLargeType() && wide;
  const margin = wp(isWide ? spacing.margin : spacing.md);
  return (
    <SectionProvider section={section}>
      <MarginContext.Provider value={margin}>
        <SafeAreaView style={styles.safe} edges={edges}>
          <View style={[styles.body, { paddingHorizontal: margin }, style]}>
            {children}
          </View>
        </SafeAreaView>
      </MarginContext.Provider>
    </SectionProvider>
  );
}

/**
 * A ScrollView that runs edge to edge while its contents keep the screen's
 * margin. Inside the margin, the scroll indicator would sit on top of the
 * content and anything drawn past the margin would be cut off.
 */
export function ScreenScroll({
  contentContainerStyle,
  ...rest
}: React.ComponentProps<typeof ScrollView>) {
  const margin = useContext(MarginContext);
  return (
    <ScrollView
      {...rest}
      style={[styles.scroll, { marginHorizontal: -margin }]}
      contentContainerStyle={[
        { paddingHorizontal: margin },
        contentContainerStyle,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
  },
  body: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
});
