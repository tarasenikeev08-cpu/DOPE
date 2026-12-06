/**
 * @format
 *
 * App smoke test.
 *
 * Injects a node:sqlite-backed data layer. Without it the app would open the
 * real op-sqlite database, which cannot load under Jest, and DataProvider would
 * render its error state — so the test would "pass" while asserting nothing.
 *
 * SafeAreaProvider renders nothing until it has window metrics, and no layout
 * event fires under the test renderer, so initialWindowMetrics is stubbed.
 */
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  initialWindowMetrics: {
    frame: { x: 0, y: 0, width: 390, height: 844 },
    insets: { top: 47, left: 0, right: 0, bottom: 34 },
  },
}));

import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import App from '../src/app/App';
import {
  createTestDataLayer,
  type TestDataLayer,
} from '../src/data/testing/createTestDataLayer';

describe('App', () => {
  let harness: TestDataLayer;

  beforeEach(async () => {
    harness = await createTestDataLayer({ at: new Date() });
  });

  afterEach(async () => {
    await harness.dispose();
  });

  it('renders the initial route with the data layer wired up', async () => {
    let tree: ReactTestRenderer.ReactTestRenderer | undefined;

    await ReactTestRenderer.act(() => {
      tree = ReactTestRenderer.create(<App dataLayer={harness.data} />);
    });
    await ReactTestRenderer.act(async () => {});

    const text = tree!.root
      .findAllByType(Text)
      .map(node => {
        const { children } = node.props as { children?: unknown };
        return Array.isArray(children) ? children.join('') : String(children);
      })
      .join(' | ');

    // Onboarding is the initial route in the scaffold.
    expect(text).toContain('Take back your attention');

    await ReactTestRenderer.act(() => {
      tree!.unmount();
    });
  });
});
