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
import { touchHeight } from '../../../utils/proportions';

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
    // minHeight so Dynamic Type and a wrapped error can grow it, and the same
    // band on every screen, so the content below starts at the same place.
    for (const header of [
      <ScreenHeader title="Sound" />,
      <ScreenHeader title="Journal" subtitle="Saved" />,
      <ScreenHeader title="Monday" trailing={<Text>Settings</Text>} />,
    ]) {
      const style = headerStyle(header);
      expect(style.minHeight).toBeCloseTo(touchHeight(44), 5);
      expect(style.height).toBeUndefined();
    }
  });

  it('puts the title and its companion on one centre line, text or control', () => {
    for (const header of [
      <ScreenHeader title="Journal" subtitle="Saved" />,
      <ScreenHeader title="Monday" trailing={<Text>Settings</Text>} />,
    ]) {
      expect(headerStyle(header).alignItems).toBe('center');
    }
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
