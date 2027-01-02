/**
 * The dictation control under the note field.
 *
 * RECORDING STATE IS THE WHOLE DESIGN PROBLEM. Nobody should ever have to
 * wonder whether the microphone is open, so the listening state is not a
 * subtle change of tint on a button: the control grows into a panel with its
 * own border, a live transcript, and the word "Listening" next to a filled
 * dot. The two ways out — keep it or throw it away — are both present and
 * equally weighted, so stopping is never a guess.
 *
 * When dictation is blocked the reason is printed in full rather than the
 * button being quietly greyed out. "Your device cannot recognise speech
 * offline" is information; a dead button is a bug report.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '../../../components/Button';
import { Eyebrow } from '../../../components/Eyebrow';
import { colors, radius, spacing, typography } from '../../../theme';
import { hp, wp } from '../../../utils/proportions';
import type { DictationState } from '../../../dictation';

export type DictationControlProps = {
  state: DictationState;
  onBegin: () => void;
  onFinish: () => void;
  onAbandon: () => void;
  disabled?: boolean;
};

export function DictationControl({
  state,
  onBegin,
  onFinish,
  onAbandon,
  disabled = false,
}: DictationControlProps) {
  const { status, partial, message, heardNothing } = state;

  if (status === 'listening' || status === 'starting') {
    const isLive = status === 'listening';

    return (
      <View
        style={styles.panel}
        accessibilityLiveRegion="polite"
        accessibilityLabel={
          isLive
            ? `Listening. ${partial || 'Nothing heard yet.'}`
            : 'Starting dictation'
        }
      >
        <View style={styles.panelHead}>
          <View style={styles.statusRow}>
            <View style={[styles.dot, isLive && styles.dotLive]} />
            <Eyebrow color={isLive ? colors.attentionText : colors.textMuted}>
              {isLive ? 'Listening' : 'Starting…'}
            </Eyebrow>
          </View>
          <Text style={styles.hint}>Speak, then tap Keep.</Text>
        </View>

        <Text style={styles.transcript}>
          {partial || (isLive ? 'Listening…' : '')}
        </Text>

        <View style={styles.actions}>
          <Button
            label="Keep"
            variant="ghost"
            onPress={onFinish}
            disabled={!isLive}
            accessibilityLabel="Stop dictating and keep the text"
            style={styles.action}
          />
          <Button
            label="Discard"
            variant="quiet"
            onPress={onAbandon}
            accessibilityLabel="Stop dictating and discard the text"
            style={styles.action}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.idle}>
      <Button
        label="Dictate"
        variant="ghost"
        onPress={onBegin}
        disabled={disabled || status === 'blocked'}
        accessibilityLabel="Dictate your note"
      />

      {message ? <Text style={styles.blocked}>{message}</Text> : null}

      {heardNothing ? (
        <Text style={styles.blocked}>
          Nothing was picked up. Try again, or type it instead.
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  idle: {
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  blocked: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    lineHeight: wp(typography.fontSize.micro) * typography.lineHeight.normal,
  },
  panel: {
    marginTop: spacing.sm,
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    // A live microphone gets the amber border, which is a state colour and so
    // the same wherever it appears. It is paired with the word "Listening", so
    // it never carries the meaning alone.
    borderColor: colors.attentionText,
    backgroundColor: colors.background,
  },
  panelHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  dot: {
    width: wp(spacing.sm),
    height: wp(spacing.sm),
    borderRadius: radius.pill,
    backgroundColor: colors.textMuted,
  },
  dotLive: {
    backgroundColor: colors.attentionText,
  },
  hint: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
  },
  transcript: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.label),
    lineHeight: wp(typography.fontSize.label) * typography.lineHeight.normal,
    minHeight: hp(40),
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  action: {
    flex: 1,
  },
});
