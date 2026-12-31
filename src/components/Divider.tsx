/** The hairline between two rows that share a card. */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useSection } from '../theme';

export function Divider() {
  const section = useSection();
  return <View style={[styles.line, { backgroundColor: section.line }]} />;
}

const styles = StyleSheet.create({
  line: {
    height: StyleSheet.hairlineWidth,
  },
});
