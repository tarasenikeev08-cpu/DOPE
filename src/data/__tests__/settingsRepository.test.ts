import {
  createTestDataLayer,
  type TestDataLayer,
} from '../testing/createTestDataLayer';
import { DEFAULT_SETTINGS, matchesSettingKind, SETTING_KINDS } from '../models';

describe('SettingsRepository', () => {
  let harness: TestDataLayer;

  beforeEach(async () => {
    harness = await createTestDataLayer({
      at: '2026-06-15T12:00:00Z',
      timeZone: 'America/New_York',
    });
  });

  afterEach(async () => {
    await harness.dispose();
  });

  describe('key maps stay in sync', () => {
    it('declares a kind for exactly the settings that exist', () => {
      expect(Object.keys(SETTING_KINDS).sort()).toEqual(
        Object.keys(DEFAULT_SETTINGS).sort(),
      );
    });

    it('has defaults consistent with their declared kinds', () => {
      // Guards against a nullable setting being given a non-null default, or
      // vice versa — the bug class this map exists to prevent.
      for (const [key, kind] of Object.entries(SETTING_KINDS)) {
        expect(
          matchesSettingKind(
            DEFAULT_SETTINGS[key as keyof typeof DEFAULT_SETTINGS],
            kind,
          ),
        ).toBe(true);
      }
    });
  });

  describe('defaults', () => {
    it('returns defaults on a fresh database', async () => {
      expect(await harness.data.settings.getAll()).toEqual(DEFAULT_SETTINGS);
    });

    it('fills in defaults for keys that were never written', async () => {
      await harness.data.settings.set('soundwaveVolume', 0.4);

      const all = await harness.data.settings.getAll();
      expect(all.soundwaveVolume).toBe(0.4);
      expect(all.hapticsEnabled).toBe(DEFAULT_SETTINGS.hapticsEnabled);
    });
  });

  describe('read / write', () => {
    it('round-trips each value type', async () => {
      await harness.data.settings.set('hapticsEnabled', false);
      await harness.data.settings.set('soundwaveVolume', 0.25);
      await harness.data.settings.set('dailyCheckInReminderMinute', 1_260);
      await harness.data.settings.set('lastKnownTimeZone', 'Asia/Tokyo');

      expect(await harness.data.settings.get('hapticsEnabled')).toBe(false);
      expect(await harness.data.settings.get('soundwaveVolume')).toBe(0.25);
      expect(
        await harness.data.settings.get('dailyCheckInReminderMinute'),
      ).toBe(1_260);
      expect(await harness.data.settings.get('lastKnownTimeZone')).toBe(
        'Asia/Tokyo',
      );
    });

    it('stores null without falling back to the default', async () => {
      await harness.data.settings.set('dailyCheckInReminderMinute', 540);
      await harness.data.settings.set('dailyCheckInReminderMinute', null);
      expect(
        await harness.data.settings.get('dailyCheckInReminderMinute'),
      ).toBeNull();
    });

    it('overwrites rather than duplicating a key', async () => {
      await harness.data.settings.set('soundwaveVolume', 0.1);
      await harness.data.settings.set('soundwaveVolume', 0.9);

      const { rows } = await harness.driver.execute(
        'SELECT COUNT(*) AS n FROM settings WHERE key = ?',
        ['soundwaveVolume'],
      );
      expect(rows[0].n).toBe(1);
      expect(await harness.data.settings.get('soundwaveVolume')).toBe(0.9);
    });

    it('updates several keys atomically and returns the merged result', async () => {
      const merged = await harness.data.settings.update({
        notificationsEnabled: true,
        soundwaveVolume: 0.5,
      });

      expect(merged.notificationsEnabled).toBe(true);
      expect(merged.soundwaveVolume).toBe(0.5);
      expect(merged.hapticsEnabled).toBe(DEFAULT_SETTINGS.hapticsEnabled);
    });

    it('rejects unknown keys', async () => {
      await expect(
        // @ts-expect-error — exercising the runtime guard
        harness.data.settings.set('nope', 1),
      ).rejects.toThrow(/Unknown setting/);
      await expect(
        // @ts-expect-error — exercising the runtime guard
        harness.data.settings.update({ nope: 1 }),
      ).rejects.toThrow(/Unknown setting/);
    });

    it('writes nothing when an update contains an unknown key', async () => {
      await expect(
        harness.data.settings.update({
          soundwaveVolume: 0.33,
          // @ts-expect-error — exercising the runtime guard
          nope: true,
        }),
      ).rejects.toThrow();

      // The whole patch was rejected before any write.
      expect(await harness.data.settings.get('soundwaveVolume')).toBe(
        DEFAULT_SETTINGS.soundwaveVolume,
      );
    });

    it('resets back to defaults', async () => {
      await harness.data.settings.update({
        hapticsEnabled: false,
        soundwaveVolume: 0.2,
      });
      await harness.data.settings.reset();

      expect(await harness.data.settings.getAll()).toEqual(DEFAULT_SETTINGS);
    });
  });

  describe('onboarding state', () => {
    it('starts incomplete', async () => {
      expect(await harness.data.settings.isOnboardingCompleted()).toBe(false);
      expect(
        await harness.data.settings.get('onboardingCompletedAtMs'),
      ).toBeNull();
    });

    it('records completion with a timestamp', async () => {
      await harness.data.settings.completeOnboarding();

      expect(await harness.data.settings.isOnboardingCompleted()).toBe(true);
      expect(await harness.data.settings.get('onboardingCompletedAtMs')).toBe(
        Date.parse('2026-06-15T12:00:00Z'),
      );
    });

    it('accepts an explicit completion instant', async () => {
      await harness.data.settings.completeOnboarding({
        atMs: 1_700_000_000_000,
      });
      expect(await harness.data.settings.get('onboardingCompletedAtMs')).toBe(
        1_700_000_000_000,
      );
    });
  });

  describe('timezone memory (travel detection)', () => {
    it('remembers the active zone', async () => {
      harness.time.setTimeZone('Asia/Tokyo');
      await harness.data.settings.rememberTimeZone();
      expect(await harness.data.settings.get('lastKnownTimeZone')).toBe(
        'Asia/Tokyo',
      );

      harness.time.setTimeZone('Europe/London');
      await harness.data.settings.rememberTimeZone();
      expect(await harness.data.settings.get('lastKnownTimeZone')).toBe(
        'Europe/London',
      );
    });

    it('accepts an explicit zone', async () => {
      await harness.data.settings.rememberTimeZone('Pacific/Kiritimati');
      expect(await harness.data.settings.get('lastKnownTimeZone')).toBe(
        'Pacific/Kiritimati',
      );
    });
  });

  describe('resilience to reshaped or stale stored values', () => {
    it('ignores a stored key this build no longer knows', async () => {
      await harness.driver.execute(
        'INSERT INTO settings (key, value, updated_at_ms) VALUES (?, ?, ?)',
        ['removedInV2', '"stale"', 0],
      );

      const all = await harness.data.settings.getAll();
      expect(all).toEqual(DEFAULT_SETTINGS);
      expect('removedInV2' in all).toBe(false);
    });

    it('falls back to the default when a stored value has the wrong type', async () => {
      // An older build stored a string where a number now lives.
      await harness.driver.execute(
        'INSERT INTO settings (key, value, updated_at_ms) VALUES (?, ?, ?)',
        ['soundwaveVolume', '"loud"', 0],
      );

      expect(await harness.data.settings.get('soundwaveVolume')).toBe(
        DEFAULT_SETTINGS.soundwaveVolume,
      );
    });

    it('falls back to the default when the stored JSON is corrupt', async () => {
      await harness.driver.execute(
        'INSERT INTO settings (key, value, updated_at_ms) VALUES (?, ?, ?)',
        ['hapticsEnabled', '{not json', 0],
      );

      expect(await harness.data.settings.get('hapticsEnabled')).toBe(
        DEFAULT_SETTINGS.hapticsEnabled,
      );
    });
  });
});
