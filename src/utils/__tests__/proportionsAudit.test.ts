/**
 * THE PROPORTIONS PRINCIPLE, ENFORCED ACROSS THE WHOLE SOURCE TREE.
 *
 * Every layout size is a fraction of the 390x844 reference, scaled at the use
 * site. That only holds if nobody writes a bare number, and `Placeholder.tsx`
 * showed it does not hold on its own: it carried five raw type sizes for
 * months, so the one screen built on it did not scale with the device at all.
 *
 * This test reads the source rather than the rendered output, because the bug
 * is a missing function call and no snapshot can see one.
 */
import fs from 'fs';
import path from 'path';

const SRC = path.join(__dirname, '..', '..');

/** Properties whose value must be proportional, or an approved constant. */
const SIZE_PROPS = [
  'width',
  'height',
  'minHeight',
  'maxHeight',
  'minWidth',
  'maxWidth',
  'margin',
  'marginTop',
  'marginBottom',
  'marginLeft',
  'marginRight',
  'marginVertical',
  'marginHorizontal',
  'padding',
  'paddingTop',
  'paddingBottom',
  'paddingLeft',
  'paddingRight',
  'paddingVertical',
  'paddingHorizontal',
  'gap',
  'rowGap',
  'columnGap',
  'fontSize',
  'lineHeight',
];

/**
 * An approved way to express a size: a proportion helper, a scale token, the
 * platform hairline, or arithmetic over those.
 */
const APPROVED =
  /\b(wp|hp|wpct|hpct|touchHeight|touchWidth|spacing|radius|typography|MIN_TOUCH_TARGET|Math\.(max|min|round)|useProportions|StyleSheet\.hairlineWidth)\b/;

/**
 * Files exempt, with the reason. The tab bar's size, inset and lift are
 * specified in points, because a thumb and a home indicator are the same size
 * on every phone. The spacing scale is where the tokens get their numbers.
 */
const EXEMPT = new Set([
  'navigation/MainTabs.tsx',
  'navigation/tabBarMetrics.ts',
  'theme/spacing.ts',
]);

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === '__tests__' ? [] : sourceFiles(full);
    }
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

type Offence = { file: string; line: number; text: string };

function rawSizes(): Offence[] {
  const found: Offence[] = [];
  for (const file of sourceFiles(SRC)) {
    const rel = path.relative(SRC, file).split(path.sep).join('/');
    if (EXEMPT.has(rel)) {
      continue;
    }
    if (file.endsWith('.d.ts')) {
      continue;
    }
    fs.readFileSync(file, 'utf8')
      .split('\n')
      .forEach((line, i) => {
        const match = line.match(
          new RegExp(`^\\s*(${SIZE_PROPS.join('|')}): (.+?),?\\s*$`),
        );
        if (!match) {
          return;
        }
        const value = match[2].replace(/,$/, '');
        if (APPROVED.test(value)) {
          return;
        }
        // 0 is dimensionless. '100%' / '50%' fill a parent that is itself
        // proportional, which is the principle rather than a breach of it.
        if (/^-?0$/.test(value) || /^'-?\d+(\.\d+)?%'$/.test(value)) {
          return;
        }
        if (/^-?\d+(\.\d+)?$/.test(value)) {
          found.push({ file: rel, line: i + 1, text: line.trim() });
        }
      });
  }
  return found;
}

describe('the proportions principle', () => {
  it('finds no raw layout sizes outside the tab bar', () => {
    // Printed in full on failure: the point is to say WHERE, not just that.
    expect(rawSizes()).toEqual([]);
  });

  it('is actually looking at the source, not at nothing', () => {
    // Guards the guard. If a refactor moves the tree or breaks the regex, this
    // fails loudly instead of passing an empty sweep.
    expect(sourceFiles(SRC).length).toBeGreaterThan(50);
  });
});
