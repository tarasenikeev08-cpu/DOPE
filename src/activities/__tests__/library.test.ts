/**
 * Guards on the library CONTENT.
 *
 * The important ones enforce the standing safety rule at the top of
 * library.ts. A rule in a comment is a rule someone forgets during review;
 * these make adding an unsafe item fail the build instead.
 */
import fs from 'fs';
import path from 'path';
import {
  ACTIVITY_LIBRARY,
  ACTIVITY_TIERS,
  activitiesByTier,
  defaultSpanDays,
  findActivity,
  isHighEffort,
} from '../library';

const LIBRARY_SOURCE = fs.readFileSync(
  path.join(__dirname, '..', 'library.ts'),
  'utf8',
);

describe('the standing safety rule', () => {
  it('is stated in the library source, where it cannot be lost', () => {
    expect(LIBRARY_SOURCE).toContain('SAFE TO GET WRONG');
    expect(LIBRARY_SOURCE).toContain('STANDING SAFETY RULE');
    // The doubling test is the operative bar; keep it written down.
    expect(LIBRARY_SOURCE).toContain('DOUBLING');
  });

  it.each(ACTIVITY_LIBRARY.map(item => [item.id, item] as const))(
    '%s suggests nothing involving not eating or restriction',
    (_id, item) => {
      const text = `${item.name} ${item.description}`.toLowerCase();

      // Phrases that would mean the item had become a fast or an elimination
      // diet. "not a fast" is how the water item rules itself out, so the
      // check is for the harmful forms rather than the bare word.
      for (const banned of [
        'fast for',
        'fasting',
        'skip breakfast',
        'skip lunch',
        'skip dinner',
        'skip a meal',
        'stop eating',
        'without food',
        'no food',
        'calorie',
        'cut carbs',
        'detox tea',
        'cleanse',
      ]) {
        expect({ id: item.id, banned, found: text.includes(banned) }).toEqual({
          id: item.id,
          banned,
          found: false,
        });
      }
    },
  );

  it('keeps the water practice explicitly a drinks change, not a fast', () => {
    const item = findActivity('three_days_water_only');
    expect(item).not.toBeNull();
    expect(item!.description).toMatch(/still eat/i);
    expect(item!.description).toMatch(/not a fast/i);
  });

  it('classifies every item that mentions caffeine, either way', () => {
    // The backstop: inferring "cuts caffeine" from the wording is fragile in
    // both directions — "a litre of water before coffee" removes none, and a
    // future item could remove it without using the word. So anything that
    // mentions it at all has to be classified deliberately.
    const mentions = ACTIVITY_LIBRARY.filter(item =>
      /coffee|caffeine|\btea\b/i.test(`${item.name} ${item.description}`),
    );

    expect(mentions.length).toBeGreaterThan(0);
    for (const item of mentions) {
      expect({ id: item.id, classified: item.cutsCaffeine }).toEqual({
        id: item.id,
        classified: expect.any(Boolean),
      });
    }
  });

  it('warns about headaches on every caffeine-cutting item', () => {
    const cutting = ACTIVITY_LIBRARY.filter(item => item.cutsCaffeine === true);

    expect(cutting.length).toBeGreaterThan(0);
    for (const item of cutting) {
      expect({ id: item.id, note: item.whatToExpect ?? '' }).toEqual({
        id: item.id,
        note: expect.stringMatching(/headache/i),
      });
      expect(item.whatToExpect).toMatch(/withdrawal|passes|first day/i);
      // And it must not read as an endurance test.
      expect(item.whatToExpect).toMatch(/if it is unmanageable, stop/i);
    }
  });

  it('does not flag an item that merely mentions coffee', () => {
    expect(findActivity('water_on_waking')?.cutsCaffeine).toBe(false);
    expect(findActivity('water_on_waking')?.whatToExpect).toBeUndefined();
  });

  it('never prescribes an intensity or a maximum', () => {
    for (const item of ACTIVITY_LIBRARY) {
      const text = `${item.name} ${item.description}`.toLowerCase();
      for (const banned of [
        'to failure',
        'as many as you can',
        'max out',
        'personal best',
      ]) {
        expect({ id: item.id, banned, found: text.includes(banned) }).toEqual({
          id: item.id,
          banned,
          found: false,
        });
      }
    }
  });
});

describe('library shape', () => {
  it('covers all three tiers', () => {
    for (const tier of ACTIVITY_TIERS) {
      expect({ tier, count: activitiesByTier(tier).length }).toEqual({
        tier,
        count: expect.any(Number),
      });
      expect(activitiesByTier(tier).length).toBeGreaterThanOrEqual(3);
    }
  });

  it('holds 10 to 15 items', () => {
    expect(ACTIVITY_LIBRARY.length).toBeGreaterThanOrEqual(10);
    expect(ACTIVITY_LIBRARY.length).toBeLessThanOrEqual(15);
  });

  it('has unique, stable-looking ids', () => {
    const ids = ACTIVITY_LIBRARY.map(item => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id).toMatch(/^[a-z][a-z0-9_]*$/);
    }
  });

  it('gives every item a name and a description', () => {
    for (const item of ACTIVITY_LIBRARY) {
      expect(item.name.trim()).not.toBe('');
      expect(item.description.trim().length).toBeGreaterThan(20);
    }
  });

  it('gives a span only to multi-day practices', () => {
    for (const item of ACTIVITY_LIBRARY) {
      if (item.tier === 'multi_day') {
        expect(defaultSpanDays(item)).toBeGreaterThanOrEqual(2);
      } else {
        expect(defaultSpanDays(item)).toBeNull();
        expect(item.defaultDays).toBeUndefined();
      }
    }
  });

  it('treats only the two-minute tier as low effort', () => {
    expect(isHighEffort('two_minute')).toBe(false);
    expect(isHighEffort('one_day')).toBe(true);
    expect(isHighEffort('multi_day')).toBe(true);
  });

  it('resolves ids, and reports an unknown one as null', () => {
    expect(findActivity('water_on_waking')?.tier).toBe('two_minute');
    expect(findActivity('nope')).toBeNull();
  });
});
