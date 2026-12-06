/**
 * Render smoke test: Home mounts inside a real navigator and shows the hero
 * plus every section, at the 390×844 reference frame.
 */
import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { HomeScreen } from '../HomeScreen';

const Stack = createNativeStackNavigator();

const REFERENCE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function renderedText(root: ReactTestRenderer.ReactTestInstance): string {
  return root
    .findAllByType(Text)
    .map(node => {
      const { children } = node.props as { children?: unknown };
      if (children === undefined || children === null) {
        return '';
      }
      return Array.isArray(children) ? children.join('') : String(children);
    })
    .join(' | ');
}

describe('HomeScreen', () => {
  it('renders the Focus Score hero and every section', async () => {
    let tree: ReactTestRenderer.ReactTestRenderer | undefined;

    await ReactTestRenderer.act(() => {
      tree = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={REFERENCE_METRICS}>
          <NavigationContainer>
            <Stack.Navigator>
              <Stack.Screen
                name="Home"
                component={HomeScreen}
                options={{ headerShown: false }}
              />
            </Stack.Navigator>
          </NavigationContainer>
        </SafeAreaProvider>,
      );
    });

    const text = renderedText(tree!.root);

    // Hero. Eyebrows are uppercased in STYLE, so the underlying (accessible)
    // text is sentence case — which is what these assert.
    expect(text).toContain('Focus score');
    expect(text).toContain('74');
    expect(text).toContain('/100');
    expect(text).toContain('Last 14 days');
    // Sections
    expect(text).toContain('Monday 15 June');
    expect(text).toContain('Blocking active');
    expect(text).toContain('Deep work');
    expect(text).toContain('Today’s routine');
    expect(text).toContain('Journal');
    expect(text).toContain('Soundwaves');
    expect(text).toContain('Not checked in');

    await ReactTestRenderer.act(() => {
      tree!.unmount();
    });
  });

  it('uses exactly one flex spacer (the one-flex-gap rule)', async () => {
    let tree: ReactTestRenderer.ReactTestRenderer | undefined;
    await ReactTestRenderer.act(() => {
      tree = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={REFERENCE_METRICS}>
          <NavigationContainer>
            <Stack.Navigator>
              <Stack.Screen
                name="Home"
                component={HomeScreen}
                options={{ headerShown: false }}
              />
            </Stack.Navigator>
          </NavigationContainer>
        </SafeAreaProvider>,
      );
    });

    // Count Views whose own style sets flex: 1 and nothing else structural —
    // i.e. dedicated spacers. The Screen/Card wrappers use flex differently.
    const json = JSON.stringify(tree!.toJSON());
    const spacers = json.match(/"flex":1,"minHeight":\d+(\.\d+)?/g) ?? [];
    expect(spacers).toHaveLength(1);

    await ReactTestRenderer.act(() => {
      tree!.unmount();
    });
  });
  it('keeps a stable hook order across repeated re-renders and a remount', async () => {
    // A Rules of Hooks violation (conditional hook / hook after an early
    // return) surfaces as "change in the order of Hooks" on a SUBSEQUENT
    // render, not the first — so render, re-render several times, then remount.
    const element = (
      <SafeAreaProvider initialMetrics={REFERENCE_METRICS}>
        <NavigationContainer>
          <Stack.Navigator>
            <Stack.Screen
              name="Home"
              component={HomeScreen}
              options={{ headerShown: false }}
            />
          </Stack.Navigator>
        </NavigationContainer>
      </SafeAreaProvider>
    );

    const errors: unknown[] = [];
    const originalError = console.error;
    console.error = (...args: unknown[]) => {
      errors.push(args[0]);
    };

    try {
      let tree: ReactTestRenderer.ReactTestRenderer | undefined;
      await ReactTestRenderer.act(() => {
        tree = ReactTestRenderer.create(element);
      });

      for (let i = 0; i < 5; i += 1) {
        await ReactTestRenderer.act(() => {
          tree!.update(element);
        });
      }

      await ReactTestRenderer.act(() => {
        tree!.unmount();
      });

      // Remount from scratch.
      await ReactTestRenderer.act(() => {
        tree = ReactTestRenderer.create(element);
      });
      await ReactTestRenderer.act(() => {
        tree!.update(element);
      });

      expect(renderedText(tree!.root)).toContain('74');

      await ReactTestRenderer.act(() => {
        tree!.unmount();
      });
    } finally {
      console.error = originalError;
    }

    const hookErrors = errors
      .map(e => String(e))
      .filter(
        message =>
          message.includes('order of Hooks') ||
          message.includes('Rules of Hooks') ||
          message.includes('Invalid hook call'),
      );
    expect(hookErrors).toEqual([]);
  });
});
