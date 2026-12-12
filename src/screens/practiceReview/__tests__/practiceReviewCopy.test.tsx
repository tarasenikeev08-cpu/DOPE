/**
 * THE HONESTY GUARD.
 *
 * Renders the screen in every state it has and asserts that nothing on it
 * claims a practice caused, raised, improved or affected anything, and that
 * no change is ever expressed as a percentage. Rendered text rather than
 * source, so a comment discussing "aftereffect" cannot trip it and a string
 * added in a component cannot slip past it.
 */
import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DataProvider } from '../../../data/DataProvider';
import {
  createTestDataLayer,
  type TestDataLayer,
} from '../../../data/testing/createTestDataLayer';
import { addLocalDays, type LocalDate } from '../../../data/time/localDay';
import {
  STANDING_CAVEAT,
  comparisonSentence,
  overlapSentence,
  spanSentence,
  waitingSentence,
  type PracticeReviewRow,
  type SpanReview,
} from '../practiceReviewViewModel';
import { PracticeReviewScreen } from '../PracticeReviewScreen';

const Stack = createNativeStackNavigator();
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

type Instance = ReactTestRenderer.ReactTestInstance;

/**
 * Words that would turn a description into a claim.
 *
 * Split by why each is banned, because the reasons differ and a future
 * reviewer needs to know which bar a new word has to clear.
 */
const CAUSAL_VERBS = [
  'caused',
  'causes',
  'causing',
  'raised',
  'raises',
  'improve',
  'improved',
  'improves',
  'boost',
  'boosted',
  'increased your',
  'decreased your',
  'lifted',
  'thanks to',
  'because of',
  'leads to',
  'led to',
  'results in',
  'resulted in',
  'works for you',
  'is working',
];

const EFFECT_NOUNS = ['the effect of', 'its effect', 'impact on', 'benefit of'];

/** Statistical language would imply a rigour that is not here. */
const STATS_WORDS = [
  'significant',
  'significance',
  'p-value',
  'p =',
  'correlation',
  'correlated',
  'confidence interval',
  'sample size',
  'statistically',
  'hypothesis',
  'margin of error',
  'standard deviation',
];

const BANNED = [...CAUSAL_VERBS, ...EFFECT_NOUNS, ...STATS_WORDS];

function flatten(children: unknown): string {
  if (
    children === null ||
    children === undefined ||
    typeof children === 'boolean'
  ) {
    return '';
  }
  if (Array.isArray(children)) {
    return children.map(flatten).join('');
  }
  if (typeof children === 'object' && 'props' in (children as object)) {
    return flatten(
      (children as { props?: { children?: unknown } }).props?.children,
    );
  }
  return String(children);
}

function textOf(root: Instance): string {
  return root
    .findAllByType(Text)
    .map(node => flatten((node.props as { children?: unknown }).children))
    .join(' | ');
}

/** The assertion every rendered state goes through. */
function assertDescriptive(label: string, text: string) {
  // The standing caveat is removed before the scan because it is the one
  // place the vocabulary legitimately appears — "not what caused what" is a
  // DENIAL of causation, and a substring match cannot tell the two apart.
  // It is a single fixed, reviewed string, and it has its own assertions
  // below, so exempting it here removes a false positive rather than a check.
  const lower = text.split(STANDING_CAVEAT).join(' ').toLowerCase();

  for (const phrase of BANNED) {
    expect({ state: label, phrase, found: lower.includes(phrase) }).toEqual({
      state: label,
      phrase,
      found: false,
    });
  }

  // No percentage anywhere: a change expressed as a percentage reads as an
  // effect size however it is captioned.
  expect({ state: label, percent: /\d\s*%|percent/i.test(text) }).toEqual({
    state: label,
    percent: false,
  });
}

const TODAY = '2026-12-12';
const day = (offset: number): LocalDate => addLocalDays(TODAY, offset);

describe('nothing on this screen makes a causal claim', () => {
  let harness: TestDataLayer;
  let tree: ReactTestRenderer.ReactTestRenderer;

  const settled = (localDate: LocalDate, score: number) =>
    harness.data.focusScores.save({
      localDate,
      score,
      breakdown: { warmUpFactor: 1, confidence: 1, daysOfData: 20 },
    });

  async function mount() {
    await ReactTestRenderer.act(async () => {
      tree = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={METRICS}>
          <DataProvider dataLayer={harness.data}>
            <NavigationContainer>
              <Stack.Navigator>
                <Stack.Screen name="Review" component={PracticeReviewScreen} />
              </Stack.Navigator>
            </NavigationContainer>
          </DataProvider>
        </SafeAreaProvider>,
      );
    });
    for (let pass = 0; pass < 8; pass += 1) {
      await ReactTestRenderer.act(async () => {});
    }
    return tree.root;
  }

  async function keepOn(
    activityId: string,
    offsets: number[],
    tier: 'two_minute' | 'one_day' = 'two_minute',
  ) {
    const adoption = await harness.data.activities.adopt({
      activityId,
      tier,
      startedOn: day(Math.min(...offsets)),
    });
    for (const offset of offsets) {
      await harness.data.activities.logDay(adoption.id, 'kept', {
        localDate: day(offset),
      });
    }
  }

  beforeEach(async () => {
    harness = await createTestDataLayer({
      at: `${TODAY}T12:00:00Z`,
      timeZone: 'UTC',
    });
  });

  afterEach(async () => {
    if (tree) {
      await ReactTestRenderer.act(() => {
        tree.unmount();
      });
    }
    await harness.dispose();
  });

  it('on a fresh install with nothing logged', async () => {
    const text = textOf(await mount());

    assertDescriptive('empty', text);
    expect(text).toContain('Nothing logged yet');
    expect(text).not.toContain('NaN');
    expect(text).not.toContain('undefined');
  });

  it('below the threshold, which is the common case', async () => {
    for (const offset of [-2, -1, 0]) {
      await settled(day(offset), 70);
    }
    await keepOn('water_on_waking', [-1, 0]);

    const text = textOf(await mount());

    assertDescriptive('below threshold', text);
    expect(text).toContain('Nothing has enough days behind it yet');
    expect(text).toContain('3 more');
    // No averages are on screen at all below the threshold.
    expect(text).not.toContain('averaged');
  });

  it('above the threshold, with a comparison on screen', async () => {
    for (let offset = -11; offset <= 0; offset += 1) {
      await settled(day(offset), offset >= -5 ? 80 : 60);
    }
    await keepOn('water_on_waking', [-5, -4, -3, -2, -1, 0]);

    const root = await mount();
    const text = textOf(root);

    assertDescriptive('ready', text);
    expect(text).toContain('averaged 80');
    expect(text).toContain('higher on the days you kept it');
    expect(text).toContain(STANDING_CAVEAT);
  });

  it('with two practices overlapping, which is the normal case', async () => {
    for (let offset = -11; offset <= 0; offset += 1) {
      await settled(day(offset), offset >= -5 ? 80 : 60);
    }
    await keepOn('water_on_waking', [-5, -4, -3, -2, -1, 0]);
    await keepOn('twenty_breaths', [-5, -4, -3, -2, -1, 0]);

    const text = textOf(await mount());

    assertDescriptive('overlapping', text);
    expect(text).toContain('cannot be put down to either');
  });

  it('with a finished multi-day run and its aftereffect', async () => {
    const adoption = await harness.data.activities.adopt({
      activityId: 'three_days_water_only',
      tier: 'multi_day',
      startedOn: day(-9),
      endsOn: day(-7),
    });
    for (const offset of [-9, -8, -7]) {
      await settled(day(offset), 60);
      await harness.data.activities.logDay(adoption.id, 'kept', {
        localDate: day(offset),
      });
    }
    for (const offset of [-6, -5, -4, -3, -2, -1, 0]) {
      await settled(day(offset), 80);
    }
    await harness.data.activities.setAdoptionStatus(adoption.id, 'completed');

    const text = textOf(await mount());

    assertDescriptive('multi-day run', text);
    expect(text).toContain('averaged 60');
    expect(text).toContain('80 across the 7 scored days after it');
  });

  it('when the score was still settling on every logged day', async () => {
    for (const offset of [-2, -1, 0]) {
      await harness.data.focusScores.save({
        localDate: day(offset),
        score: 55,
        breakdown: { warmUpFactor: 0.43, confidence: 0.43, daysOfData: 3 },
      });
    }
    await keepOn('water_on_waking', [-2, -1, 0]);

    const text = textOf(await mount());

    assertDescriptive('all warming up', text);
    expect(text).toContain('0 scored days');
    expect(text).not.toContain('NaN');
  });
});

describe('every sentence the copy can produce', () => {
  const row = (over: Partial<PracticeReviewRow> = {}): PracticeReviewRow => ({
    activityId: 'water_on_waking',
    name: 'A litre of water on waking',
    tier: 'two_minute',
    state: 'ready',
    keptDays: 6,
    otherDays: 7,
    keptAverage: 74,
    otherAverage: 68,
    pointsApart: 6,
    higherSide: 'kept',
    keptDaysNeeded: 0,
    otherDaysNeeded: 0,
    overlaps: [],
    spans: [],
    ...over,
  });

  const span = (over: Partial<SpanReview> = {}): SpanReview => ({
    adoptionId: 'ad_1',
    startedOn: '2026-12-01',
    endsOn: '2026-12-03',
    duringDays: 3,
    duringAverage: 60,
    afterDays: 7,
    afterAverage: 80,
    hasEnough: true,
    ...over,
  });

  it('stays descriptive across every branch', () => {
    const sentences: string[] = [
      STANDING_CAVEAT,
      comparisonSentence(row()),
      comparisonSentence(
        row({ higherSide: 'other', keptAverage: 60, otherAverage: 80 }),
      ),
      comparisonSentence(row({ keptAverage: null })),
      waitingSentence(
        row({ state: 'too_few_kept', keptDays: 1, keptDaysNeeded: 4 }),
      ),
      waitingSentence(
        row({ state: 'too_few_kept', keptDays: 4, keptDaysNeeded: 1 }),
      ),
      waitingSentence(row({ state: 'too_few_other', otherDays: 1 })),
      waitingSentence(row({ state: 'no_logs' })),
      overlapSentence(
        row({
          overlaps: [
            { activityId: 'x', name: 'Twenty slow breaths', sharedDays: 3 },
          ],
        }),
      ) ?? '',
      spanSentence(span()),
      spanSentence(span({ hasEnough: false })),
    ];

    for (const [index, sentence] of sentences.entries()) {
      assertDescriptive(`sentence ${index}`, sentence);
    }
  });

  it('says plainly that this is not a finding about cause', () => {
    expect(STANDING_CAVEAT).toContain('not what caused what');
    expect(STANDING_CAVEAT).toContain('cannot show');
  });

  it('never phrases the gap as an amount gained', () => {
    const text = comparisonSentence(row());

    expect(text).toContain('averaged 74 on the 6 days you kept this');
    expect(text).toContain('68 on the other 7 scored days');
    expect(text).not.toMatch(/\+\d/);
    expect(text).not.toContain('more');
  });
});
