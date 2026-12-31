/**
 * Colour, type size, corner radius and letter spacing come from the theme.
 *
 * This is what makes the look one change instead of forty: a screen that writes
 * its own hex keeps its old colour through every redesign. Read from source,
 * because a rendered value cannot say where it came from. Layout sizes have
 * their own version of this in utils/__tests__/proportionsAudit.test.ts.
 */
import fs from 'fs';
import path from 'path';

const SRC = path.join(__dirname, '..', '..');

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === '__tests__' || entry.name === 'theme'
        ? []
        : sourceFiles(full);
    }
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

/** Comments may name a colour. Code may not. */
function withoutComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, text => text.replace(/[^\n]/g, ' '))
    .replace(/(^|\s)\/\/.*$/gm, '$1');
}

const RULES: [string, RegExp][] = [
  ['a raw colour', /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/],
  [
    'a named colour',
    /\b(?:color|backgroundColor|\w*[bB]orderColor|stroke|fill)\s*[:=]\s*\{?['"](?!none|url|transparent)[a-z]+['"]/,
  ],
  [
    'a raw type size, radius or letter spacing',
    /\b(?:fontSize|borderRadius|letterSpacing)\s*:\s*-?\d/,
  ],
  ['a raw font weight', /\bfontWeight\s*:\s*['"\d]/],
];

function offences(): string[] {
  return sourceFiles(SRC).flatMap(file =>
    withoutComments(fs.readFileSync(file, 'utf8'))
      .split('\n')
      .flatMap((line, i) =>
        RULES.filter(([, pattern]) => pattern.test(line)).map(
          ([name]) =>
            `${path.relative(SRC, file)}:${i + 1} ${name}: ${line.trim()}`,
        ),
      ),
  );
}

describe('hardcoded values', () => {
  it('finds none outside the theme', () => {
    expect(offences()).toEqual([]);
  });

  it('would find one', () => {
    const caught = (line: string) =>
      RULES.some(([, pattern]) => pattern.test(line));
    expect(caught("color: '#D946EF',")).toBe(true);
    expect(caught("backgroundColor: 'black',")).toBe(true);
    expect(caught('borderRadius: 12,')).toBe(true);
    expect(caught("fontWeight: '600',")).toBe(true);
    expect(caught('color: colors.textMuted,')).toBe(false);
    expect(sourceFiles(SRC).length).toBeGreaterThan(50);
  });
});
