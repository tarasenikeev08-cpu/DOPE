/**
 * ScoreGauge — the Focus Score as light.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * THREE STATES
 * ══════════════════════════════════════════════════════════════════════════
 *   NONE         the bare track, and '--' where the number will be.
 *   CALIBRATING  the arc filled to the score in neutral grey, and unlit. The
 *                number is the same grey.
 *   SETTLED      the same arc in the accent, lit and glowing.
 *
 * It is always one number. The number and the arc keep their place and size in
 * every state, so what changes between them is the colour and nothing else.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * THE LIGHT IS LAYERED STROKES, NOT A BLUR
 * ══════════════════════════════════════════════════════════════════════════
 * A pale core, the hue, and two halos: the same path stroked wider at low
 * opacity. Real blurs need an SVG filter, which is rasterised on the CPU on
 * iOS, and this sits in a ScrollView.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * GREY TO ACCENT
 * ══════════════════════════════════════════════════════════════════════════
 * On the day calibration ends the grey arc takes on the accent and lights up.
 * It only ever runs that way: going back to grey is a plain redraw.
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
import { colors, motion, spacing, typography } from '../../theme';
import { mixColor } from '../../utils/mixColor';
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

export type GaugeReading =
  | { state: 'none' }
  | { state: 'calibrating'; score: number }
  | { state: 'settled'; score: number };

/**
 * On Home: with the stroke, 61% of the width of the screen. Scales with it, like
 * the type inside.
 */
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

/** Numerals this size grow less than body text. */
const NUMERAL_MAX_SCALE = 1.3;
const NOTE_MAX_SCALE = 1.6;
/**
 * Past this the calibration pill no longer fits beside the stroke, so Home puts
 * it under the arc instead, where it can grow as far as it is asked to.
 */
const PILL_MAX_SCALE = 1.15;
export const PILL_PADDING = { x: wp(spacing.tile), y: wp(spacing.xs) } as const;

const WORD = 'HOLDING';
/** Widths in em, rounded up: 'Calibrating · 2 of 4', and the word as tracked. */
const PILL_EMS = 10;
const WORD_EMS = 6.3;

const mix = (from: number, to: number, t: number) => from + (to - from) * t;

/**
 * Where everything in the gauge goes at the current type size. `slotTop` is
 * measured from the top of the gauge as the layout sees it, for whoever draws
 * the pill.
 */
export function useGaugeLayout(noteChars = 0) {
  const { fontScale } = useWindowDimensions();
  const isPillInside = fontScale <= PILL_MAX_SCALE;
  const box = gaugeBox(RADIUS, STROKE, BLEED);
  const text = layoutGaugeText({
    radius: RADIUS,
    stroke: STROKE,
    numeralScale: Math.min(fontScale, NUMERAL_MAX_SCALE),
    textScale: Math.min(fontScale, NOTE_MAX_SCALE),
    numeral: wp(typography.fontSize.hero),
    note: wp(typography.fontSize.caption),
    slot: isPillInside
      ? {
          size: wp(typography.fontSize.caption),
          ems: PILL_EMS,
          padX: PILL_PADDING.x,
          padY: PILL_PADDING.y,
        }
      : {
          size: wp(typography.fontSize.state),
          ems: WORD_EMS,
          padX: 0,
          padY: 0,
        },
    noteChars,
  });
  return {
    box,
    text,
    slotTop: box.centreY - BLEED + text.slotTop,
    wordSize: isPillInside
      ? wp(typography.fontSize.state) * fontScale
      : text.slotSize,
    isPillInside,
  };
}

type ScoreGaugeProps = {
  reading: GaugeReading;
  /** One short line in the arc's opening, such as 'From yesterday'. */
  note?: string | null;
  /** Calibration ended with this score, so it arrives in grey and lights up. */
  justSettled?: boolean;
};

/** 0 to 1 once when `isPlaying` turns true, and 1 at every other time. */
function useLightUp(isPlaying: boolean): number {
  const [progress, setProgress] = useState(() =>
    isPlaying && !prefersReducedMotion() ? 0 : 1,
  );
  const driver = useRef(new Animated.Value(0)).current;

  // A layout effect, so a gauge that is already on screen when calibration ends
  // does not show one frame in full colour first.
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
      duration: motion.calibratedMs,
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
  justSettled = false,
}: ScoreGaugeProps) {
  const { box, text, wordSize } = useGaugeLayout(note?.length ?? 0);
  const progress = useLightUp(reading.state === 'settled' && justSettled);
  /** How much of the accent is showing. */
  const t = reading.state === 'settled' ? progress : 0;

  const score = reading.state === 'none' ? null : reading.score;
  const arc =
    score === null || score <= 0
      ? null
      : arcPath(
          box.centreX,
          box.centreY,
          RADIUS,
          scoreSpan(0, score, RADIUS, STROKE),
        );
  const light = lightForScore(score ?? 0);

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
        {arc && t > 0
          ? GLOW.map(layer => (
              <Path
                key={layer.spread}
                testID="gauge-glow"
                d={arc}
                stroke={colors.scoreArc}
                strokeOpacity={layer.opacity * light * t}
                strokeWidth={STROKE + layer.spread}
                strokeLinecap="round"
                fill="none"
              />
            ))
          : null}
        {arc ? (
          <Path
            testID="gauge-arc"
            d={arc}
            stroke={mixColor(colors.scoreProvisional, colors.scoreArc, t)}
            strokeWidth={STROKE}
            strokeLinecap="round"
            fill="none"
          />
        ) : null}
        {arc && t > 0 ? (
          <Path
            testID="gauge-core"
            d={arc}
            stroke={colors.scoreArcHigh}
            strokeOpacity={mix(CORE_FLOOR, 1, light) * t}
            strokeWidth={STROKE * CORE_WIDTH}
            strokeLinecap="round"
            fill="none"
          />
        ) : null}
      </Svg>

      {/*
        The number and the word are placed by layoutGaugeText, which has already
        applied Dynamic Type and proved the clearance. Letting Text scale again
        would undo that.
      */}
      <Text
        testID="hero-numeral"
        allowFontScaling={false}
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[
          styles.number,
          {
            color:
              score === null
                ? colors.textMuted
                : mixColor(colors.scoreProvisional, colors.scoreNumeral, t),
            top: box.centreY + text.numeralTop,
            height: text.numeralHeight,
            lineHeight: text.numeralHeight,
            left: box.centreX - text.maxWidth / 2,
            width: text.maxWidth,
            fontSize: text.numeralSize,
          },
        ]}
      >
        {score ?? '--'}
      </Text>
      {reading.state === 'settled' ? (
        <Text
          testID="gauge-word"
          allowFontScaling={false}
          numberOfLines={1}
          style={[
            styles.word,
            {
              top: box.centreY + text.slotTop,
              height: text.slotHeight,
              lineHeight: text.slotHeight,
              left: box.centreX - text.maxWidth / 2,
              width: text.maxWidth,
              fontSize: wordSize,
              opacity: t,
            },
          ]}
        >
          {WORD}
        </Text>
      ) : null}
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
  word: {
    position: 'absolute',
    textAlign: 'center',
    color: colors.textLabel,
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
});
