/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║  STANDING SAFETY RULE FOR THIS LIBRARY — applies now and to every item   ║
 * ║  ever added, by anyone, in any future version.                           ║
 * ║                                                                          ║
 * ║      EVERY SUGGESTION MUST BE SAFE TO GET WRONG.                         ║
 * ║                                                                          ║
 * ║  Users WILL overdo these. Someone told to do 50 push-ups will do 150;    ║
 * ║  someone told to drink water will drink more than asked; someone three   ║
 * ║  days into a practice will decide that seven would be better. The app    ║
 * ║  cannot supervise any of it, and it is not a clinician. So the only      ║
 * ║  acceptable items are ones where overdoing them is uncomfortable at      ║
 * ║  worst, never harmful.                                                   ║
 * ║                                                                          ║
 * ║  NEVER ADD anything involving:                                           ║
 * ║    · not eating — fasting, skipping meals, calorie or portion limits     ║
 * ║    · restriction of any food group framed as elimination                 ║
 * ║    · sleep deprivation, cold/heat exposure, breath-holding               ║
 * ║    · exercise to failure, maximal lifts, or a prescribed intensity       ║
 * ║    · anything where DOUBLING the dose causes harm rather than just       ║
 * ║      discomfort — that doubling test is the bar                          ║
 * ║    · anything a reasonable person might read as medical advice           ║
 * ║                                                                          ║
 * ║  The "three days of water only" item is deliberately worded as STILL     ║
 * ║  EATING NORMALLY. It is a drinks swap, not a fast. Keep it that way.     ║
 * ║  Any future variation that quietly becomes a fast must be rejected.      ║
 * ║                                                                          ║
 * ║  CAFFEINE: set `cutsCaffeine` on ANY item whose wording mentions coffee, ║
 * ║  tea or caffeine — true or false, but never left unset. An item that     ║
 * ║  sets it true must carry a `whatToExpect` warning about headaches in the ║
 * ║  first days, so they read as expected rather than as something going     ║
 * ║  wrong. A test enforces both halves.                                     ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 *
 * The library is DATA, not components — the same decision as the legal copy.
 * It is diffable, testable, and the safety rule above can be enforced by a
 * test rather than by whoever reviews the pull request remembering it.
 */
import type { ActivityDefinition, ActivityTier } from '../data/models';

/**
 * Tier meanings, which the rotation rules depend on:
 *
 *   two_minute  Done before you have finished thinking about it. Low effort,
 *               so these are safe to suggest at any time.
 *   one_day     A single day's deliberate effort. HIGH effort.
 *   multi_day   A commitment spanning days, with each day kept or missed.
 *               HIGH effort, and gated behind a track record.
 */
export const ACTIVITY_TIERS: readonly ActivityTier[] = [
  'two_minute',
  'one_day',
  'multi_day',
];

export const TIER_LABELS: Record<ActivityTier, string> = {
  two_minute: '2 minutes',
  one_day: 'One day',
  multi_day: 'Multi-day',
};

/**
 * A tier the rotation rules treat as a real commitment. Derived rather than
 * stored on each item, so a new tier cannot forget to declare itself.
 */
export function isHighEffort(tier: ActivityTier): boolean {
  return tier !== 'two_minute';
}

/**
 * Ordered roughly from least to most demanding WITHIN each tier. The rotation
 * picks the first eligible item, so this order is the default progression a
 * user is walked through — it is a design decision, not an arbitrary list.
 */
export const ACTIVITY_LIBRARY: readonly ActivityDefinition[] = [
  // ── 2-minute ─────────────────────────────────────────────────────────────
  {
    id: 'water_on_waking',
    tier: 'two_minute',
    name: 'A litre of water on waking',
    description:
      'Before coffee, before your phone. Leave it by the bed the night before so it is already there.',
    // Mentions coffee, takes none away — it only moves it later in the morning.
    cutsCaffeine: false,
  },
  {
    id: 'daylight_before_screen',
    tier: 'two_minute',
    name: 'Daylight before screens',
    description:
      'Two minutes outside, or at an open window, before you look at a screen. Cloudy still counts.',
  },
  {
    id: 'one_thing_on_paper',
    tier: 'two_minute',
    name: 'One thing, on paper',
    description:
      'Write down the single thing that would make today count. On paper, not in an app.',
  },
  {
    id: 'phone_face_down_meal',
    tier: 'two_minute',
    name: 'Phone face down at one meal',
    description:
      'Pick one meal. Phone face down and out of reach until you have finished eating.',
  },
  {
    id: 'twenty_breaths',
    tier: 'two_minute',
    name: 'Twenty slow breaths',
    description:
      'Before the first message of the day, twenty unhurried breaths. Nothing fancy — just slower than usual.',
  },

  // ── One day ──────────────────────────────────────────────────────────────
  {
    id: 'walk_unplugged',
    tier: 'one_day',
    name: 'A 20-minute walk, unplugged',
    description:
      'Outdoors, no podcast, no music, no call. Let it be boring — that is the whole exercise.',
  },
  {
    id: 'phone_out_of_bedroom',
    tier: 'one_day',
    name: 'Phone out of the bedroom',
    description:
      'One night. Charge it in another room and use a clock, or the alarm you already own.',
  },
  {
    id: 'fifty_push_ups',
    tier: 'one_day',
    name: '50 push-ups across the day',
    description:
      'In as many sets as you like, whenever you like. On your knees is fine. Stop if a set hurts.',
    whatToExpect:
      'Expect to be sore tomorrow if you are not used to it. Spread them out rather than doing them in one go.',
  },
  {
    id: 'cook_one_meal',
    tier: 'one_day',
    name: 'Cook one meal, no screen',
    description:
      'From scratch, with nothing playing. Simple is fine — eggs count.',
  },
  {
    id: 'day_without_social',
    tier: 'one_day',
    name: 'One day off social media',
    description:
      'A single day. Log out rather than relying on willpower, and tell anyone who would worry.',
  },

  // ── Multi-day ────────────────────────────────────────────────────────────
  {
    id: 'three_days_no_social',
    tier: 'multi_day',
    name: 'Three days off social media',
    defaultDays: 3,
    description:
      'Three consecutive days. Log out on every device on day one, so returning takes a deliberate act.',
  },
  {
    id: 'five_mornings_phone_free',
    tier: 'multi_day',
    name: 'Five phone-free mornings',
    defaultDays: 5,
    description:
      'Five mornings where the first hour has no phone in it. Weekends count, and they are the easy ones.',
  },
  {
    id: 'three_days_water_only',
    tier: 'multi_day',
    name: 'Three days of water only',
    defaultDays: 3,
    description:
      'Three days where water is the only thing you drink — no coffee, tea, soda, juice or alcohol. You still eat completely normally; this is a drinks change, not a fast.',
    cutsCaffeine: true,
    whatToExpect:
      'If you usually drink coffee or tea, expect a headache on the first day or two, and possibly some irritability. That is ordinary caffeine withdrawal, not something going wrong, and it passes. Keep drinking water through it. If it is unmanageable, stop — this is not a test of endurance.',
  },
  {
    id: 'five_days_walking',
    tier: 'multi_day',
    name: 'A walk every day for five days',
    defaultDays: 5,
    description:
      'Twenty minutes outdoors, five days running. The streak is the point, not the pace.',
  },
  {
    id: 'seven_days_no_late_screens',
    tier: 'multi_day',
    name: 'Seven nights, no screens after 10pm',
    defaultDays: 7,
    description:
      'A week of putting screens down at 22:00. Decide in advance what you will do with the hour instead.',
  },
];

/** Index for id lookups. The library is small, but the lookup is everywhere. */
const BY_ID = new Map(ACTIVITY_LIBRARY.map(item => [item.id, item]));

export function findActivity(id: string): ActivityDefinition | null {
  return BY_ID.get(id) ?? null;
}

/** The library grouped by tier, in the order declared above. */
export function activitiesByTier(
  tier: ActivityTier,
): readonly ActivityDefinition[] {
  return ACTIVITY_LIBRARY.filter(item => item.tier === tier);
}

/**
 * How many days a multi-day adoption runs for by default. Single-day tiers
 * have no span at all, which is why this returns null rather than 1 — the
 * caller must not create an end date for them.
 */
export function defaultSpanDays(item: ActivityDefinition): number | null {
  return item.tier === 'multi_day' ? item.defaultDays ?? 3 : null;
}
