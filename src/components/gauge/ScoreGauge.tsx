/**
 * ScoreGauge — the Focus Score as light.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * THE SHAPE SAYS WHICH STATE THIS IS
 * ══════════════════════════════════════════════════════════════════════════
 *   SETTLED   the arc is filled from zero to the score, lit, and glowing.
 *   SETTLING  nothing is filled. A short unlit steel band sits on the track
 *             where the score could land, with the range as the number.
 *   NOTHING   the bare track.
 *
 * A band floating away from zero cannot be mistaken for a small score, which is
 * what a dimmer or shorter filled arc would look like.
 *
 * The range comes from settling.ts, the same function the Trends card and the
 * widget use. Nothing here widens or centres it.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * THE LIGHT IS LAYERED STROKES, NOT A BLUR
 * ══════════════════════════════════════════════════════════════════════════
 * A pale core, the hue, and two halos: the same path stroked wider at low
 * opacity. Real blurs need an SVG filter, which is rasterised on the CPU on
 * iOS, and this sits in a ScrollView.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * THE COLLAPSE
 * ══════════════════════════════════════════════════════════════════════════
 * On the settling day the band's near end runs back to zero while its far end
 * travels to the score, and it lights as it goes. One shape becoming another
 * rather than a swap. It starts from the last real range, not an invented one.
 *
 * It drives React state from an Animated listener instead of animating SVG
 * props, so it does not depend on how the SVG library handles native drivers.
 */
import React, { useLayoutEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors, motion, typography } from '../../theme';
import { wp } from '../../utils/proportions';
import { prefersReducedMotion } from '../../utils/reduceMotion';
import {
  arcPath,
  gaugeBox,
  layoutGaugeText,
  lightForScore,
  scoreSpan,
  trackSpan,
} from './gaugeGeometry';

export type ScoreRange = { low: number; high: number };

export type GaugeReading =
  | { state: 'settled'; score: number }
  /** `range` is null when both ends are the same number. */
  | { state: 'settling'; score: number; range: ScoreRange | null }
  | { state: 'none' };

/** On Home. Scales with the width of the screen, like the type inside it. */
const RADIUS = wp(112);
const STROKE = wp(14);

/**
 * Widest first. `spread` is how far a halo reaches past the stroke in total,
 * and the two add up beside the arc. Opacities are at full light.
 */
const GLOW = [
  { spread: wp(22), opacity: 0.11 },
  { spread: wp(11), opacity: 0.28 },
];
const BLEED = GLOW[0].spread / 2;
/** The hot line along the middle, as a fraction of the stroke. */
const CORE_WIDTH = 0.36;
/**
 * How strongly the core shows when the score is lowest. It is there at every
 * score, so a settled arc always reads as lit; the rest of it is the light.
 */
const CORE_FLOOR = 0.5;

/** Numerals this size grow less than body text; the word grows more. */
const NUMERAL_MAX_SCALE = 1.3;
const WORD_MAX_SCALE = 1.6;

const WORDS = {
  settled: 'HOLDING',
  settling: 'SETTLING',
  none: 'NO READING',
} as const;
/**
 * SETTLING is measured for HOLDING too, so the word and the number hold still
 * when one becomes the other.
 */
const WORD_CHARS = {
  settled: WORDS.settling.length,
  settling: WORDS.settling.length,
  none: WORDS.none.length,
} as const;

const mix = (from: number, to: number, t: number) => from + (to - from) * t;
/** Progress through one part of the collapse. */
const during = (t: number, start: number, end: number) =>
  Math.min(1, Math.max(0, (t - start) / (end - start)));

type ScoreGaugeProps = {
  reading: GaugeReading;
  /** One short line in the arc's opening, when the word alone would mislead. */
  note?: string | null;
  /**
   * Set on the day the range closes: the last range there was. Playing the
   * collapse is the only thing it does.
   */
  settlingFrom?: ScoreRange | null;
};

/** 0 to 1 once when `from` first appears, and 1 at every other time. */
function useSettleProgress(from: ScoreRange | null): number {
  const isPlaying = from !== null;
  const [progress, setProgress] = useState(() =>
    isPlaying && !prefersReducedMotion() ? 0 : 1,
  );
  const driver = useRef(new Animated.Value(0)).current;

  // A layout effect, so a gauge that is already on screen when the range closes
  // does not show one frame of the finished arc before the collapse begins.
  useLayoutEffect(() => {
    if (!isPlaying || prefersReducedMotion()) {
      setProgress(1);
      return;
    }
    driver.setValue(0);
    setProgress(0);
    const listener = driver.addListener(({ value }) => setProgress(value));
    const animation = Animated.timing(driver, {
      toValue: 1,
      duration: motion.settleMs,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: false,
    });
    animation.start();
    return () => {
      animation.stop();
      driver.removeListener(listener);
    };
  }, [driver, isPlaying]);

  return progress;
}

export function ScoreGauge({
  reading,
  note = null,
  settlingFrom = null,
}: ScoreGaugeProps) {
  const { fontScale } = useWindowDimensions();
  const from = reading.state === 'settled' ? settlingFrom : null;
  const t = useSettleProgress(from);

  const range =
    reading.state === 'settling' &&
    reading.range &&
    reading.range.low !== reading.range.high
      ? reading.range
      : null;
  /** The range on screen: today's, or the one now closing. */
  const shownRange = range ?? from;
  const rangeText = shownRange ? `${shownRange.low}–${shownRange.high}` : '';

  const box = gaugeBox(RADIUS, STROKE, BLEED);
  const text = layoutGaugeText({
    radius: RADIUS,
    stroke: STROKE,
    numeralScale: Math.min(fontScale, NUMERAL_MAX_SCALE),
    wordScale: Math.min(fontScale, WORD_MAX_SCALE),
    numeral: wp(typography.fontSize.hero),
    range: wp(typography.fontSize.heroRange),
    word: wp(typography.fontSize.state),
    note: wp(typography.fontSize.caption),
    wordChars: WORD_CHARS[reading.state],
    rangeChars: Math.max(rangeText.length, 5),
    noteChars: note?.length ?? 0,
  });
  const path = (low: number, high: number) =>
    arcPath(
      box.centreX,
      box.centreY,
      RADIUS,
      scoreSpan(low, high, RADIUS, STROKE),
    );

  // ── What is drawn, given how far through the collapse this is ─────────────
  const lit = (() => {
    if (reading.state !== 'settled' || reading.score <= 0) {
      return null;
    }
    const start = from ?? { low: 0, high: reading.score };
    return {
      d: path(mix(start.low, 0, t), mix(start.high, reading.score, t)),
      ink: from ? during(t, 0.2, 0.6) : 1,
      light: lightForScore(reading.score) * (from ? during(t, 0.45, 1) : 1),
    };
  })();
  const band = (() => {
    if (reading.state === 'settling') {
      const span = range ?? { low: reading.score, high: reading.score };
      return { d: path(span.low, span.high), opacity: 1 };
    }
    return lit && from && t < 1
      ? { d: lit.d, opacity: 1 - during(t, 0.35, 0.75) }
      : null;
  })();

  const isClosing = from !== null && t < 1;
  const rangeOpacity = isClosing ? 1 - during(t, 0.1, 0.4) : 1;
  const numeralOpacity = isClosing ? during(t, 0.45, 0.8) : 1;
  const single =
    reading.state === 'none' || range ? null : String(reading.score);
  // The word is always the state the arc is showing, in the arc's own colour, so
  // it stays SETTLING in steel until the band has started to light.
  const word = isClosing && t < 0.4 ? 'settling' : reading.state;

  return (
    <View
      style={[
        styles.root,
        // The glow bleeds past the arc; the layout should not know about it.
        {
          width: box.width,
          height: box.height,
          margin: -BLEED,
        },
      ]}
      testID="score-gauge"
    >
      <Svg width={box.width} height={box.height}>
        <Path
          testID="gauge-track"
          d={arcPath(
            box.centreX,
            box.centreY,
            RADIUS,
            trackSpan(RADIUS, STROKE),
          )}
          stroke={colors.gaugeTrack}
          strokeWidth={STROKE}
          strokeLinecap="round"
          fill="none"
        />
        {band ? (
          <Path
            testID="gauge-band"
            d={band.d}
            stroke={colors.settlingText}
            strokeOpacity={band.opacity}
            strokeWidth={STROKE}
            strokeLinecap="round"
            fill="none"
          />
        ) : null}
        {lit
          ? GLOW.map(layer => (
              <Path
                key={layer.spread}
                testID="gauge-glow"
                d={lit.d}
                stroke={colors.scoreArc}
                strokeOpacity={layer.opacity * lit.light}
                strokeWidth={STROKE + layer.spread}
                strokeLinecap="round"
                fill="none"
              />
            ))
          : null}
        {lit ? (
          <>
            <Path
              testID="gauge-arc"
              d={lit.d}
              stroke={colors.scoreArc}
              strokeOpacity={lit.ink}
              strokeWidth={STROKE}
              strokeLinecap="round"
              fill="none"
            />
            <Path
              testID="gauge-core"
              d={lit.d}
              stroke={colors.scoreArcHigh}
              strokeOpacity={lit.ink * mix(CORE_FLOOR, 1, lit.light)}
              strokeWidth={STROKE * CORE_WIDTH}
              strokeLinecap="round"
              fill="none"
            />
          </>
        ) : null}
      </Svg>

      {/*
        The number and the word are placed by layoutGaugeText, which has already
        applied Dynamic Type and proved the clearance. Letting Text scale again
        would undo that.
      */}
      {range || isClosing ? (
        <Text
          testID="hero-range"
          allowFontScaling={false}
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[
            styles.number,
            styles.numberSettling,
            {
              top: box.centreY + text.numeralTop,
              height: text.numeralHeight,
              lineHeight: text.numeralHeight,
              left: box.centreX - text.maxWidth / 2,
              width: text.maxWidth,
              fontSize: text.rangeSize,
              opacity: rangeOpacity,
            },
          ]}
        >
          {rangeText}
        </Text>
      ) : null}
      {range ? null : (
        <Text
          testID="hero-numeral"
          allowFontScaling={false}
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[
            styles.number,
            reading.state === 'settled'
              ? styles.numberSettled
              : reading.state === 'settling'
              ? styles.numberSettling
              : styles.numberNone,
            {
              top: box.centreY + text.numeralTop,
              height: text.numeralHeight,
              lineHeight: text.numeralHeight,
              left: box.centreX - text.maxWidth / 2,
              width: text.maxWidth,
              fontSize: text.numeralSize,
              opacity: numeralOpacity,
            },
          ]}
        >
          {single ?? '--'}
        </Text>
      )}
      <Text
        testID="gauge-word"
        allowFontScaling={false}
        numberOfLines={1}
        style={[
          styles.word,
          WORD_STYLE[word],
          {
            top: box.centreY + text.wordTop,
            height: text.wordHeight,
            lineHeight: text.wordHeight,
            left: box.centreX - text.maxWidth / 2,
            width: text.maxWidth,
            fontSize: text.wordSize,
          },
        ]}
      >
        {WORDS[word]}
      </Text>
      {note ? (
        <Text
          testID="gauge-note"
          allowFontScaling={false}
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[
            styles.note,
            {
              top: box.centreY + text.noteTop,
              height: text.noteHeight,
              lineHeight: text.noteHeight,
              left: box.centreX - text.maxWidth / 2,
              width: text.maxWidth,
              fontSize: text.noteSize,
            },
          ]}
        >
          {note}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    alignSelf: 'center',
  },
  number: {
    position: 'absolute',
    textAlign: 'center',
    fontWeight: typography.fontWeight.medium,
    letterSpacing: typography.letterSpacing.numeral,
    ...typography.tabularNums,
  },
  numberSettled: {
    color: colors.scoreNumeral,
  },
  numberSettling: {
    color: colors.settlingText,
  },
  numberNone: {
    color: colors.textMuted,
  },
  word: {
    position: 'absolute',
    textAlign: 'center',
    fontWeight: typography.fontWeight.semibold,
    letterSpacing: typography.letterSpacing.state,
    // Tracking adds a trailing gap; this puts the word back on the axis.
    paddingLeft: typography.letterSpacing.state,
  },
  note: {
    position: 'absolute',
    textAlign: 'center',
    color: colors.textLabel,
  },
  /** The arc's own colour, not a tint of it. The same is true below. */
  wordSettled: {
    color: colors.scoreArc,
  },
  wordSettling: {
    color: colors.settlingText,
  },
  wordNone: {
    color: colors.textMuted,
  },
});

const WORD_STYLE = {
  settled: styles.wordSettled,
  settling: styles.wordSettling,
  none: styles.wordNone,
} as const;
