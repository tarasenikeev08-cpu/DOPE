/**
 * QuickEntryTiles — the two things the user does on Home: log a check-in, or
 * start a soundwave.
 *
 * Paired side by side because they are peers, and each carries one line of
 * real state so the tile answers "do I need to do this?" before it is tapped.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card } from '../../../components/Card';
import { Eyebrow } from '../../../components/Eyebrow';
import { colors, spacing, typography } from '../../../theme';
import { hp, wp } from '../../../utils/proportions';
import type { HomeQuickEntries } from '../homeViewModel';

type QuickEntryTilesProps = {
  quick: HomeQuickEntries;
  onJournalPress: () => void;
  onSoundwavesPress: () => void;
};

type TileProps = {
  label: string;
  caption: string;
  /** Draws attention to the caption when it represents an outstanding action. */
  captionHighlighted?: boolean;
  onPress: () => void;
};

function Tile({ label, caption, captionHighlighted, onPress }: TileProps) {
  return (
    <Card
      onPress={onPress}
      accessibilityLabel={`${label}. ${caption}.`}
      style={styles.tile}
    >
      <View style={styles.tileTop}>
        <Eyebrow>{label}</Eyebrow>
        <Text style={styles.chevron}>›</Text>
      </View>
      <Text
        style={[
          styles.caption,
          captionHighlighted && styles.captionHighlighted,
        ]}
        numberOfLines={2}
      >
        {caption}
      </Text>
    </Card>
  );
}

export function QuickEntryTiles({
  quick,
  onJournalPress,
  onSoundwavesPress,
}: QuickEntryTilesProps) {
  return (
    <View style={styles.row}>
      <Tile
        label="Journal"
        caption={quick.journalCaption}
        captionHighlighted={!quick.journalDone}
        onPress={onJournalPress}
      />
      <Tile
        label="Soundwaves"
        caption={quick.soundwavesCaption}
        onPress={onSoundwavesPress}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  tile: {
    flex: 1,
  },
  tileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  chevron: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.h3),
    lineHeight: wp(typography.fontSize.h3),
  },
  caption: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.label),
    fontWeight: typography.fontWeight.medium,
    letterSpacing: typography.letterSpacing.tight,
    marginTop: hp(8),
  },
  captionHighlighted: {
    color: colors.textPrimary,
  },
});
