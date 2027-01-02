/**
 * End-to-end: the whole onboarding flow, driven through the real App so the
 * gate, the nested stack and the reset-to-Home are all exercised, against real
 * SQLite.
 */
import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import App from '../../../app/App';
import {
  createTestDataLayer,
  type TestDataLayer,
} from '../../../data/testing/createTestDataLayer';
import { STARTER_BLOCKS } from '../onboardingContent';

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  initialWindowMetrics: {
    frame: { x: 0, y: 0, width: 390, height: 844 },
    insets: { top: 47, left: 0, right: 0, bottom: 34 },
  },
}));

type Instance = ReactTestRenderer.ReactTestInstance;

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

describe('Onboarding flow (wired to the real persistence layer)', () => {
  let harness: TestDataLayer;
  let tree: ReactTestRenderer.ReactTestRenderer;

  async function mount() {
    await ReactTestRenderer.act(() => {
      tree = ReactTestRenderer.create(<App dataLayer={harness.data} />);
    });
    await ReactTestRenderer.act(async () => {});
    return tree.root;
  }

  /**
   * Finds a pressable by label, taking the LAST match.
   *
   * A native stack keeps previously-pushed screens mounted, so several steps
   * are in the tree at once and share labels ("Continue", "Go back"). Later in
   * the tree means later in the stack, i.e. the screen actually on top — which
   * is the only one a real user could press.
   */
  function findPressable(root: Instance, label: string): Instance | undefined {
    const matches = root.findAll(
      node =>
        node.props?.accessibilityLabel === label &&
        typeof node.props?.onPress === 'function',
      { deep: true },
    );
    return matches[matches.length - 1];
  }

  async function press(root: Instance, label: string) {
    const target = findPressable(root, label);
    if (!target) {
      throw new Error(`No pressable labelled "${label}"`);
    }
    await ReactTestRenderer.act(async () => {
      target.props.onPress();
    });
    await ReactTestRenderer.act(async () => {});
  }

  beforeEach(async () => {
    harness = await createTestDataLayer({ at: new Date() });
  });

  afterEach(async () => {
    if (tree) {
      await ReactTestRenderer.act(() => {
        tree.unmount();
      });
    }
    await harness.dispose();
  });

  describe('gating', () => {
    it('opens on the hook for a user who has not onboarded', async () => {
      const root = await mount();
      expect(textOf(root)).toContain('Take back your attention.');
      expect(textOf(root)).toContain('No account, no sync');
    });

    it('skips straight to the app for a returning user', async () => {
      await harness.data.settings.completeOnboarding();

      const root = await mount();
      const text = textOf(root);
      // Never shows a frame of onboarding...
      expect(text).not.toContain('Take back your attention.');
      // ...and lands on Home.
      expect(text).toContain('Calibrating · 0 of 4');
    });
  });

  describe('when an answer cannot be saved', () => {
    it('stays on the step, says so, and lets the user try again', async () => {
      const root = await mount();
      await press(root, 'Begin');
      const set = jest
        .spyOn(harness.data.settings, 'set')
        .mockRejectedValueOnce(new Error('disk full'));

      await press(root, 'Continue');
      expect(textOf(root)).toContain('could not be saved');
      expect(textOf(root)).not.toContain('What should be blocked?');

      await press(root, 'Continue');
      expect(textOf(root)).toContain('What should be blocked?');
      set.mockRestore();
    });
  });

  describe('walking the whole flow', () => {
    it('saves each answer and finishes on Home', async () => {
      const root = await mount();

      await press(root, 'Begin');
      expect(textOf(root)).toContain('What is pulling at you?');

      await press(root, 'Social feeds');
      await press(root, 'Short video');
      await press(root, 'Continue');
      expect(textOf(root)).toContain('What should be blocked?');

      await press(root, 'Social');
      await press(root, 'Continue');
      expect(textOf(root)).toContain('Shape your day.');

      await press(root, 'Use this routine');
      expect(textOf(root)).toContain('free while it is being built');

      await press(root, 'Start using DOPE');

      // Everything landed in the database.
      const settings = await harness.data.settings.getAll();
      expect(settings.resetFocusAreas).toEqual(['social', 'short_video']);
      expect(settings.blockerIntent).toEqual(['social']);
      expect(settings.onboardingCompleted).toBe(true);
      expect(settings.onboardingCompletedAtMs).not.toBeNull();

      const blocks = await harness.data.routine.listBlocks();
      expect(blocks.map(block => block.label)).toEqual(
        STARTER_BLOCKS.map(block => block.input.label),
      );

      // And the app replaced onboarding rather than stacking on top of it.
      const text = textOf(root);
      expect(text).toContain('Calibrating · 0 of 4');
      expect(text).not.toContain('Take back your attention.');
    });

    it('never shows onboarding again once finished', async () => {
      const first = await mount();
      await press(first, 'Begin');
      await press(first, 'Continue');
      await press(first, 'Continue');
      await press(first, 'Use this routine');
      await press(first, 'Start using DOPE');

      await ReactTestRenderer.act(() => {
        tree.unmount();
      });

      // Relaunch against the same database.
      const second = await mount();
      expect(textOf(second)).not.toContain('Take back your attention.');
      expect(textOf(second)).toContain('Calibrating · 0 of 4');
    });
  });

  describe('skipping', () => {
    it('records nothing but still completes', async () => {
      const root = await mount();

      await press(root, 'Begin');
      await press(root, 'Skip'); // what's pulling at you
      await press(root, 'Skip'); // blocking
      await press(root, 'Skip'); // routine
      await press(root, 'Start using DOPE');

      const settings = await harness.data.settings.getAll();
      expect(settings.resetFocusAreas).toEqual([]);
      expect(settings.blockerIntent).toEqual([]);
      expect(settings.onboardingCompleted).toBe(true);
      expect(await harness.data.routine.listBlocks()).toHaveLength(0);
      expect(textOf(root)).toContain('Calibrating · 0 of 4');
    });

    it('can continue past the routine step with nothing selected', async () => {
      const root = await mount();
      await press(root, 'Begin');
      await press(root, 'Continue');
      await press(root, 'Continue');

      // Deselect all three starters.
      for (const block of STARTER_BLOCKS) {
        await press(
          root,
          `${block.input.label}, ${minuteWindow(
            block.input.startMinute,
            block.input.endMinute,
          )}`,
        );
      }
      expect(textOf(root)).toContain('Continue without a routine');
      await press(root, 'Continue without a routine');

      expect(await harness.data.routine.listBlocks()).toHaveLength(0);
      expect(textOf(root)).toContain('free while it is being built');
    });
  });

  describe('back navigation', () => {
    it('goes back and shows the answer that was stored', async () => {
      const root = await mount();
      await press(root, 'Begin');
      await press(root, 'Games');
      await press(root, 'Continue');
      expect(textOf(root)).toContain('What should be blocked?');

      await press(root, 'Go back');
      expect(textOf(root)).toContain('What is pulling at you?');

      // Re-read from settings, so the earlier choice is still ticked.
      const games = findPressable(root, 'Games');
      expect(games?.props.accessibilityState).toEqual(
        expect.objectContaining({ checked: true }),
      );
    });

    it('does not duplicate the routine when the step is repeated', async () => {
      const root = await mount();
      await press(root, 'Begin');
      await press(root, 'Continue');
      await press(root, 'Continue');
      await press(root, 'Use this routine');
      expect(textOf(root)).toContain('free while it is being built');

      await press(root, 'Go back');
      await press(root, 'Use this routine');

      expect(await harness.data.routine.listBlocks()).toHaveLength(
        STARTER_BLOCKS.length,
      );
    });
  });

  describe('the blocker step is an honest placeholder', () => {
    it('explains that blocking is set up later and never fakes an app list', async () => {
      const root = await mount();
      await press(root, 'Begin');
      await press(root, 'Continue');

      const text = textOf(root);
      expect(text).toContain('Set up later');
      expect(text).toContain('nothing is blocked for now');
      expect(text).toContain('Apple does not tell DOPE which ones');
      // Categories, not an invented list of the user's installed apps.
      expect(text).toContain('Social');
      expect(text).toContain('Games');
    });
  });
});

function minuteWindow(start: number, end: number): string {
  const fmt = (m: number) =>
    `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(
      2,
      '0',
    )}`;
  return `${fmt(start)} – ${fmt(end)}`;
}
