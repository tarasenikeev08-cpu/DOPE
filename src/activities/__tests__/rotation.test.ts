/**
 * The rotation rules. Pure, so every rule is tested in isolation and the
 * "not randomness" claim is tested directly.
 */
import type { ActivityDefinition } from '../../data/models';
import {
  EMPTY_ROTATION_STATE,
  MULTI_DAY_UNLOCK_COMPLETIONS,
  allowedTiers,
  suggestActivity,
  type RotationState,
} from '../rotation';
import { ACTIVITY_LIBRARY } from '../library';

const state = (over: Partial<RotationState> = {}): RotationState => ({
  ...EMPTY_ROTATION_STATE,
  ...over,
});

/** A tiny library, so rules are tested rather than the shipped content. */
const LIB: ActivityDefinition[] = [
  {
    id: 'tiny_a',
    tier: 'two_minute',
    name: 'Tiny A',
    description: 'x'.repeat(30),
  },
  {
    id: 'tiny_b',
    tier: 'two_minute',
    name: 'Tiny B',
    description: 'x'.repeat(30),
  },
  { id: 'day_a', tier: 'one_day', name: 'Day A', description: 'x'.repeat(30) },
  { id: 'day_b', tier: 'one_day', name: 'Day B', description: 'x'.repeat(30) },
  {
    id: 'span_a',
    tier: 'multi_day',
    defaultDays: 3,
    name: 'Span A',
    description: 'x'.repeat(30),
  },
];

/** Enough completions to have earned a multi-day suggestion. */
const EARNED = MULTI_DAY_UNLOCK_COMPLETIONS;

describe('determinism', () => {
  it('returns the same pick for the same state, every time', () => {
    const input = state({ completedCount: EARNED });
    const picks = Array.from(
      { length: 20 },
      () => suggestActivity(input, LIB).suggestion?.id,
    );

    expect(new Set(picks).size).toBe(1);
  });

  it('is a function of its input only — no clock, no randomness', () => {
    const a = suggestActivity(state({ adoptedIds: ['tiny_a'] }), LIB);
    const b = suggestActivity(state({ adoptedIds: ['tiny_a'] }), LIB);
    expect(a).toEqual(b);
  });
});

describe('rule 1 — never re-suggest a dismissal', () => {
  it('skips a dismissed item', () => {
    const result = suggestActivity(state({ dismissedIds: ['tiny_a'] }), LIB);
    expect(result.suggestion?.id).toBe('tiny_b');
  });

  it('never returns it however much else changes', () => {
    for (const completedCount of [0, 1, 5, 50]) {
      for (const adoptedIds of [[], ['tiny_b'], ['tiny_b', 'day_a']]) {
        const result = suggestActivity(
          state({ dismissedIds: ['tiny_a'], adoptedIds, completedCount }),
          LIB,
        );
        expect(result.suggestion?.id).not.toBe('tiny_a');
      }
    }
  });

  it('reports an exhausted library rather than returning nothing silently', () => {
    const result = suggestActivity(
      state({ dismissedIds: LIB.map(item => item.id) }),
      LIB,
    );
    expect(result).toEqual({ suggestion: null, blockedBy: 'all_seen' });
  });
});

describe('rule 2 — never re-suggest what was already adopted', () => {
  it.each(['active', 'completed', 'abandoned'])(
    'skips an item adopted before (%s)',
    () => {
      const result = suggestActivity(state({ adoptedIds: ['tiny_a'] }), LIB);
      expect(result.suggestion?.id).toBe('tiny_b');
    },
  );
});

describe('rule 3 — never two high-effort items at once', () => {
  it('offers only two-minute items while a one-day practice runs', () => {
    expect(allowedTiers(state({ activeTiers: ['one_day'] }))).toEqual([
      'two_minute',
    ]);
  });

  it('offers only two-minute items while a multi-day practice runs', () => {
    expect(
      allowedTiers(
        state({ activeTiers: ['multi_day'], completedCount: EARNED }),
      ),
    ).toEqual(['two_minute']);
  });

  it('still suggests a small habit alongside a commitment', () => {
    const result = suggestActivity(
      state({ activeTiers: ['one_day'], adoptedIds: ['day_a'] }),
      LIB,
    );
    expect(result.suggestion?.tier).toBe('two_minute');
  });

  it('says why when only high-effort items are left', () => {
    const result = suggestActivity(
      state({
        activeTiers: ['one_day'],
        adoptedIds: ['tiny_a', 'tiny_b', 'day_a'],
      }),
      LIB,
    );
    expect(result).toEqual({
      suggestion: null,
      blockedBy: 'high_effort_running',
    });
  });
});

describe('rule 4 — never a multi-day while one is running', () => {
  it('bars multi-day even with a long track record', () => {
    const tiers = allowedTiers(
      state({ activeTiers: ['multi_day'], completedCount: 99 }),
    );
    expect(tiers).not.toContain('multi_day');
  });

  it('reports the multi-day block specifically, not the generic one', () => {
    const result = suggestActivity(
      state({
        activeTiers: ['multi_day'],
        completedCount: 99,
        adoptedIds: ['tiny_a', 'tiny_b'],
      }),
      LIB,
    );
    expect(result).toEqual({
      suggestion: null,
      blockedBy: 'multi_day_running',
    });
  });
});

describe('rule 5 — no multi-day commitment out of nowhere', () => {
  it('withholds multi-day from a brand-new user', () => {
    expect(allowedTiers(state({ completedCount: 0 }))).toEqual([
      'two_minute',
      'one_day',
    ]);
  });

  it.each([0, MULTI_DAY_UNLOCK_COMPLETIONS - 1])(
    'still withholds it at %i completions',
    completedCount => {
      expect(allowedTiers(state({ completedCount }))).not.toContain(
        'multi_day',
      );
    },
  );

  it('unlocks it once the track record is there', () => {
    expect(allowedTiers(state({ completedCount: EARNED }))).toContain(
      'multi_day',
    );
  });

  it('never hands a new user a multi-day item, whatever else is true', () => {
    const result = suggestActivity(
      state({ completedCount: 0, adoptedIds: ['tiny_a', 'tiny_b'] }),
      LIB,
    );
    expect(result.suggestion?.tier).toBe('one_day');
  });
});

describe('rule 6 — vary the tier', () => {
  it('moves off the tier it offered last time', () => {
    const result = suggestActivity(
      state({ lastSuggestedId: 'water_on_waking' }), // a two_minute item
      ACTIVITY_LIBRARY,
    );
    expect(result.suggestion?.tier).not.toBe('two_minute');
  });

  it('repeats a tier rather than returning nothing', () => {
    // Only two-minute items remain eligible, so varying is impossible.
    const result = suggestActivity(
      state({
        activeTiers: ['one_day'],
        adoptedIds: ['tiny_a', 'day_a', 'day_b'],
        lastSuggestedId: 'tiny_a',
      }),
      LIB,
    );
    expect(result.suggestion?.id).toBe('tiny_b');
  });

  it('ignores a last-suggested id the library no longer has', () => {
    const result = suggestActivity(state({ lastSuggestedId: 'removed' }), LIB);
    expect(result.suggestion).not.toBeNull();
  });
});

describe('against the real library', () => {
  it('offers a two-minute practice to a brand-new user', () => {
    const result = suggestActivity(EMPTY_ROTATION_STATE);
    expect(result.suggestion?.tier).toBe('two_minute');
    expect(result.blockedBy).toBe('none');
  });

  it('walks a user through varied tiers without repeating itself', () => {
    // Simulate accepting each suggestion in turn.
    let current = state();
    const seen: string[] = [];

    for (let round = 0; round < 8; round += 1) {
      const { suggestion } = suggestActivity(current);
      if (!suggestion) {
        break;
      }
      seen.push(suggestion.id);
      current = state({
        adoptedIds: [...current.adoptedIds, suggestion.id],
        // Accepted and finished immediately, so nothing is left running.
        completedCount: current.completedCount + 1,
        lastSuggestedId: suggestion.id,
      });
    }

    expect(seen.length).toBeGreaterThanOrEqual(6);
    expect(new Set(seen).size).toBe(seen.length);
    // The first suggestion is never a commitment spanning days.
    expect(ACTIVITY_LIBRARY.find(i => i.id === seen[0])?.tier).toBe(
      'two_minute',
    );
  });
});
