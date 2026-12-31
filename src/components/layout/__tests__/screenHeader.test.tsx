/**
 * The header band, pinned.
 *
 * An earlier pass unified the four tab screens' headers and, in doing so,
 * stacked the companion text below the title and dropped the reserved height.
 * Routine's and Sound's single-line headers became two lines, and every
 * screen's header height started floating with its content. These tests exist
 * so that cannot happen again quietly.
 */
import React from 'react';
import { Text, View } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { ScreenHeader } from '../ScreenHeader';
import { hp } from '../../../utils/proportions';

const flatten = (style: unknown): Record<string, unknown> =>
  Object.assign({}, ...[style].flat(Infinity).filter(Boolean));

function render(element: React.ReactElement) {
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(element);
  });
  return tree;
}

function headerStyle(element: React.ReactElement): Record<string, unknown> {
  return flatten(render(element).root.findAllByType(View)[0].props.style);
}

describe('ScreenHeader', () => {
  it('lays the title and its companion out in ONE row', () => {
    const style = headerStyle(
      <ScreenHeader title="Routine" subtitle="4 blocks" />,
    );
    expect(style.flexDirection).toBe('row');
    expect(style.justifyContent).toBe('space-between');
  });

  it('reserves a band of proportional height', () => {
    // minHeight so Dynamic Type and a wrapped error can grow it; hp() so the
    // band tracks the 844-tall reference rather than being an absolute guess.
    const style = headerStyle(
      <ScreenHeader title="Sound" subtitle="Plays in the background" />,
    );
    expect(style.minHeight).toBeCloseTo(hp(40), 5);
    expect(style.height).toBeUndefined();
  });

  it('shares a baseline with text, and centres against a control', () => {
    expect(
      headerStyle(<ScreenHeader title="Journal" subtitle="Saved" />).alignItems,
    ).toBe('baseline');
    expect(
      headerStyle(
        <ScreenHeader title="Monday" trailing={<Text>Settings</Text>} />,
      ).alignItems,
    ).toBe('center');
  });

  it('puts exactly one companion in the slot, never two', () => {
    // `trailing` wins: no screen passes both, and silently rendering a stacked
    // pair would reintroduce the two-line header.
    const tree = render(
      <ScreenHeader
        title="Monday"
        subtitle="Saved"
        trailing={<Text>Settings</Text>}
      />,
    );
    const texts = tree.root.findAllByType(Text).map(n => n.props.children);
    expect(texts).toEqual(['Monday', 'Settings']);
  });

  it('marks the title as a heading and nothing else', () => {
    const tree = render(<ScreenHeader title="Routine" subtitle="4 blocks" />);
    const headers = tree.root
      .findAllByType(Text)
      .filter(n => n.props.accessibilityRole === 'header');
    expect(headers).toHaveLength(1);
    expect(headers[0].props.children).toBe('Routine');
  });
});
