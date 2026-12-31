/**
 * FocusScoreHero — the spine of the app.
 *
 * The arc, with the number and the state word inside it. It is the one thing on
 * the screen that is lit: everything else is grey text on black, and this is a
 * light source.
 *
 *   SETTLED   a filled fuchsia arc, one number, HOLDING. One number, stated
 *             plainly, because the data supports one number.
 *
 *   SETTLING  a short steel band and a range, SETTLING, and the days of data it
 *             rests on. The engine is still pulling the reading toward 50 and
 *             the settled value is somewhere between what is shown and what the
 *             inputs say.
 *
 * The range is NOT a fixed ± spread. It comes from the warm-up arithmetic, so it
 * is not centred on anything and closes on day seven by itself. See
 * scoring/settling.ts.
 *
 * Tapping it scrolls to the week behind the number, which starts just out of
 * sight below.
 */
import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { ScoreGauge, type GaugeReading } from '../../../components/gauge';
import type { HomeFocusScore } from '../homeViewModel';

type FocusScoreHeroProps = {
  focus: HomeFocusScore;
  onPress: () => void;
};

function gaugeReading(focus: HomeFocusScore): GaugeReading {
  if (focus.score === null) {
    return { state: 'none' };
  }
  return focus.isWarmingUp
    ? { state: 'settling', score: focus.score, range: focus.scoreRange }
    : { state: 'settled', score: focus.score };
}

export function FocusScoreHero({ focus, onPress }: FocusScoreHeroProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={focus.spoken}
      accessibilityHint="Shows this week"
      style={styles.hero}
    >
      <ScoreGauge
        reading={gaugeReading(focus)}
        note={focus.note}
        settlingFrom={focus.settledFrom}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: {
    alignSelf: 'center',
  },
});
