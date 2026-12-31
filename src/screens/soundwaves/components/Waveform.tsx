/**
 * Waveform — the picture above the player.
 *
 * Decoration, and it says so by being the same whatever is loaded: it is not
 * read from the audio, so it is hidden from screen readers and does not move.
 * It lights while there is sound and dims when there is not.
 *
 * THE RIGHT HALF IS THE LEFT HALF. Only one side is written down, so the two
 * cannot drift apart, and bars and gaps are one width, so the picture runs from
 * one edge of the card's padding to the other.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { radius, useSection } from '../../../theme';
import { hp } from '../../../utils/proportions';

const HEIGHT = hp(117);

/** Edge to middle, as a share of the full height. The last is the centre bar. */
const HALF = [
  0.24, 0.48, 0.71, 0.36, 0.9, 0.6, 0.29, 0.76, 0.48, 1, 0.52, 0.76,
];
export const WAVEFORM_BARS = [...HALF, ...HALF.slice(0, -1).reverse()];

/** Above this a bar is one of the bright ones. */
const PEAK = 0.85;
const DIM = 0.4;

export function Waveform({ isPlaying }: { isPlaying: boolean }) {
  const section = useSection();
  return (
    <View
      style={styles.row}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {WAVEFORM_BARS.map((level, i) => (
        <React.Fragment key={i}>
          {i > 0 ? <View style={styles.cell} /> : null}
          <View
            testID="waveform-bar"
            style={[
              styles.cell,
              styles.bar,
              {
                height: `${level * 100}%`,
                backgroundColor:
                  isPlaying && level > PEAK ? section.high : section.fill,
                opacity: !isPlaying
                  ? DIM * level
                  : level > PEAK
                  ? 1
                  : Math.max(DIM, level * level),
              },
            ]}
          />
        </React.Fragment>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    height: HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
  },
  cell: {
    flex: 1,
  },
  bar: {
    borderRadius: radius.pill,
  },
});
