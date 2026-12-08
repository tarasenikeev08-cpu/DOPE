/**
 * The three legal screens render their real copy, with the draft warning.
 *
 * The draft banner is the point: a document that reaches the App Store with
 * "[CONTACT EMAIL]" still in it is a real risk, so the warning and the list of
 * unfilled placeholders are asserted rather than trusted.
 */
import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LEGAL_DOCUMENTS, type LegalDocument } from '../../../legal';
import { PrivacyScreen } from '../legal/PrivacyScreen';
import { TermsScreen } from '../legal/TermsScreen';
import { DisclaimerScreen } from '../legal/DisclaimerScreen';

const Stack = createNativeStackNavigator();
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const SCREENS: Record<LegalDocument['id'], React.ComponentType> = {
  privacy: PrivacyScreen,
  terms: TermsScreen,
  disclaimer: DisclaimerScreen,
};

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

async function render(Component: React.ComponentType) {
  let tree!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(
      <SafeAreaProvider initialMetrics={METRICS}>
        <NavigationContainer>
          <Stack.Navigator>
            <Stack.Screen name="Legal" component={Component} />
          </Stack.Navigator>
        </NavigationContainer>
      </SafeAreaProvider>,
    );
  });

  const text = tree.root
    .findAllByType(Text)
    .map(node => flatten((node.props as { children?: unknown }).children))
    .join(' | ');

  await ReactTestRenderer.act(() => {
    tree.unmount();
  });
  return text;
}

describe.each(LEGAL_DOCUMENTS.map(doc => [doc.id, doc] as const))(
  '%s screen',
  (id, doc) => {
    it('renders the summary and every section heading', async () => {
      const text = await render(SCREENS[id]);

      expect(text).toContain(doc.summary);
      for (const section of doc.sections) {
        expect(text).toContain(section.heading);
      }
    });

    it('renders the body of every section', async () => {
      const text = await render(SCREENS[id]);

      for (const section of doc.sections) {
        for (const paragraph of section.paragraphs) {
          expect(text).toContain(paragraph);
        }
        for (const bullet of section.bullets ?? []) {
          expect(text).toContain(bullet);
        }
      }
    });

    it('warns that the copy is a draft and lists what is unfilled', async () => {
      const text = await render(SCREENS[id]);

      expect(doc.isDraft).toBe(true);
      expect(text).toContain('Draft — for review');
      expect(text).toContain('has not been reviewed');
      for (const placeholder of doc.placeholders) {
        expect(text).toContain(placeholder);
      }
    });
  },
);

describe('privacy screen specifically', () => {
  it('states the local-first claim and the Screen Time caveat', async () => {
    const text = await render(PrivacyScreen);

    expect(text).toContain('on your own device and nowhere else');
    expect(text).toContain('none of it is sent to us');
    expect(text.toLowerCase()).toContain('screen time');
    expect(text).toContain('cannot read it');
  });
});

describe('disclaimer screen specifically', () => {
  it('says the Focus Score is behavioural, not medical', async () => {
    const text = await render(DisclaimerScreen);

    expect(text).toContain('not a medical');
    expect(text.toLowerCase()).toContain('behavioural');
  });
});
