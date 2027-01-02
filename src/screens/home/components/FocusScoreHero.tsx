/**
 * FocusScoreHero — the spine of the app.
 *
 * The arc with the number inside it, and the calibration pill until there are
 * four days of data. It is the one thing on the screen that is lit: everything
 * else is grey on black, and this is a light source.
 *
 * Tapping the arc scrolls to the week behind the number, once there is one.
 */
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  ScoreGauge,
  useGaugeLayout,
  type GaugeReading,
} from '../../../components/gauge';
import { spacing } from '../../../theme';
import { hp } from '../../../utils/proportions';
import type { HomeFocusScore } from '../homeViewModel';
import { CalibrationPill } from './CalibrationPill';

type FocusScoreHeroProps = {
  focus: HomeFocusScore;
  /** Left out when there is no week to show yet. */
  onPress?: () => void;
};

function gaugeReading({ state, score }: HomeFocusScore): GaugeReading {
  return state === 'none' || score === null
    ? { state: 'none' }
    : { state, score };
}

export function FocusScoreHero({ focus, onPress }: FocusScoreHeroProps) {
  const { slotTop, isPillInside } = useGaugeLayout();
  return (
    <View style={styles.hero}>
      <Pressable
        testID="focus-score"
        onPress={onPress}
        disabled={!onPress}
        accessible
        accessibilityRole={onPress ? 'button' : 'text'}
        accessibilityLabel={focus.spoken}
        accessibilityHint={onPress ? 'Shows this week' : undefined}
      >
        <ScoreGauge
          reading={gaugeReading(focus)}
          note={focus.note}
          justSettled={focus.justSettled}
        />
      </Pressable>
      {focus.state === 'settled' ? null : (
        <View
          pointerEvents="box-none"
          style={
            isPillInside ? [styles.inside, { top: slotTop }] : styles.under
          }
        >
          <CalibrationPill days={focus.daysOfData} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    alignSelf: 'center',
  },
  /** Over the gauge's own slot for it. See layoutGaugeText. */
  inside: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  under: {
    marginTop: hp(spacing.sm),
  },
});
