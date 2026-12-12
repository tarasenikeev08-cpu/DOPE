/**
 * Guards on the legal copy.
 *
 * The important ones tie the privacy claims to the actual code: if someone adds
 * an analytics dependency or a network call, the policy becomes false, and a
 * false privacy policy is a worse problem than a failing test.
 */
import fs from 'fs';
import path from 'path';
import { DISCLAIMER, LEGAL_DOCUMENTS, PRIVACY_POLICY, TERMS } from '../index';

const ROOT = path.join(__dirname, '..', '..', '..');

function readSourceFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== '__tests__' && entry.name !== '__mocks__') {
        readSourceFiles(full, acc);
      }
    } else if (/\.tsx?$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      acc.push(fs.readFileSync(full, 'utf8'));
    }
  }
  return acc;
}

describe('every legal document', () => {
  it.each(LEGAL_DOCUMENTS.map(doc => [doc.id, doc] as const))(
    '%s has a title, summary and sections',
    (_id, doc) => {
      expect(doc.title.trim()).not.toBe('');
      expect(doc.summary.trim()).not.toBe('');
      expect(doc.sections.length).toBeGreaterThan(0);
      for (const section of doc.sections) {
        expect(section.heading.trim()).not.toBe('');
        expect(
          section.paragraphs.length + (section.bullets?.length ?? 0),
        ).toBeGreaterThan(0);
      }
    },
  );

  it.each(LEGAL_DOCUMENTS.map(doc => [doc.id, doc] as const))(
    '%s is still flagged as a draft awaiting review',
    (_id, doc) => {
      // Flip these deliberately, once a lawyer has actually signed off.
      expect(doc.isDraft).toBe(true);
      expect(doc.placeholders.length).toBeGreaterThan(0);
    },
  );

  it('has no lorem ipsum or TODO left in the body', () => {
    for (const doc of LEGAL_DOCUMENTS) {
      const body = doc.sections
        .flatMap(s => [...s.paragraphs, ...(s.bullets ?? [])])
        .join(' ')
        .toLowerCase();
      expect(body).not.toContain('lorem');
      expect(body).not.toContain('todo');
      expect(body).not.toContain('tbc');
    }
  });

  it('keeps unfilled blanks in an obvious bracketed form', () => {
    // So a reviewer and the in-app draft banner can both spot them.
    const body = LEGAL_DOCUMENTS.flatMap(doc =>
      doc.sections.flatMap(s => s.paragraphs),
    ).join(' ');
    const blanks = body.match(/\[[A-Z ,]+\]/g) ?? [];
    expect(blanks.length).toBeGreaterThan(0);
  });
});

describe('privacy policy matches what the code actually does', () => {
  const pkg = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'),
  ) as { dependencies: Record<string, string> };

  it('claims local-only storage and no analytics', () => {
    const body = PRIVACY_POLICY.sections
      .flatMap(s => [...s.paragraphs, ...(s.bullets ?? [])])
      .join(' ');
    expect(body).toContain('No analytics');
    expect(body).toContain('No cloud sync');
    expect(body).toMatch(/no account/i);
  });

  it('ships no analytics, crash-reporting or advertising dependency', () => {
    // If this fails, the policy above is now a lie — fix the policy or drop
    // the dependency.
    const offenders = Object.keys(pkg.dependencies).filter(name =>
      /analytic|sentry|bugsnag|firebase|amplitude|mixpanel|segment|crashlytic|appsflyer|adjust|posthog|datadog|facebook/i.test(
        name,
      ),
    );
    expect(offenders).toEqual([]);
  });

  it('makes no network calls anywhere in src/', () => {
    // Comments are stripped first: this file and the policy's own header
    // discuss `fetch` and XMLHttpRequest by name, which would otherwise match
    // themselves. Stripping keeps every directory in scope.
    const stripComments = (source: string) =>
      source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

    const offenders = readSourceFiles(path.join(ROOT, 'src'))
      .map(stripComments)
      .filter(source =>
        /\bfetch\(|XMLHttpRequest|new WebSocket|axios/.test(source),
      );
    expect(offenders).toHaveLength(0);
  });

  it('opens the database locally, never a remote one', () => {
    const driver = fs.readFileSync(
      path.join(ROOT, 'src/data/db/drivers/opSqliteDriver.ts'),
      'utf8',
    );
    // op-sqlite can open remote/libsql databases; this app must not.
    expect(driver).not.toContain('openRemote');
    expect(driver).toContain('open(');
  });

  it('declares only the permissions dictation actually needs', () => {
    // This was "no permission strings at all" until dictation arrived. It is
    // now an ALLOWLIST rather than a ban: a declared usage description with
    // no code behind it still contradicts the policy and still invites App
    // Store questions, so anything beyond these two must be deliberate and
    // must come with a policy change.
    const plist = fs.readFileSync(
      path.join(ROOT, 'ios/DOPE/Info.plist'),
      'utf8',
    );
    const declared = [...plist.matchAll(/<key>(\w*UsageDescription)<\/key>/g)]
      .map(match => match[1])
      .sort();

    expect(declared).toEqual([
      'NSMicrophoneUsageDescription',
      'NSSpeechRecognitionUsageDescription',
    ]);
  });

  it('gives each permission a specific reason, not a placeholder', () => {
    // These strings ARE the system permission prompt. A vague one is a worse
    // prompt and a review risk.
    const plist = fs.readFileSync(
      path.join(ROOT, 'ios/DOPE/Info.plist'),
      'utf8',
    );

    for (const key of [
      'NSMicrophoneUsageDescription',
      'NSSpeechRecognitionUsageDescription',
    ]) {
      const value = plist.match(
        new RegExp(`<key>${key}</key>\\s*<string>([^<]*)</string>`),
      )?.[1];

      expect({ key, value }).toEqual({ key, value: expect.any(String) });
      expect(value!.length).toBeGreaterThan(40);
      expect(value!.toLowerCase()).toContain('dictat');
    }
  });

  it('the policy covers dictation, accurately', () => {
    const body = PRIVACY_POLICY.sections
      .flatMap(section => [...section.paragraphs, ...(section.bullets ?? [])])
      .join(' ');

    // The microphone is now used, so the old blanket denial must be gone.
    expect(body).not.toContain(
      'No access to your contacts, photos, microphone, camera or location.',
    );
    expect(body).toMatch(/on-device|on your device/i);
    expect(body).toMatch(/never (saved|written)/i);
    // And the refusal, not a fallback, must be stated.
    expect(body).toMatch(/switches dictation off|disabled rather than sent/i);
  });

  it('explains that Apple’s blocking tokens are unreadable by the app', () => {
    const body = PRIVACY_POLICY.sections.flatMap(s => s.paragraphs).join(' ');
    expect(body).toContain('opaque token');
    expect(body).toMatch(/cannot read/i);
  });
});

describe('disclaimer is explicit for App Store review', () => {
  const body = DISCLAIMER.sections.flatMap(s => s.paragraphs).join(' ');

  it('states the Focus Score is behavioural, not physiological', () => {
    expect(body).toMatch(/behaviour|behavioural|logged behaviour/i);
    expect(body).toContain('does not measure dopamine');
  });

  it('denies diagnosis, treatment and medical-device status', () => {
    expect(body).toMatch(/not a medical device/i);
    expect(body).toContain('diagnoses, treats, cures, prevents');
  });

  it('points people to professional help and emergency services', () => {
    expect(body).toMatch(/qualified professional/i);
    expect(body).toMatch(/emergency services/i);
  });

  it('warns that blocking is not a safety mechanism', () => {
    expect(body).toMatch(/not a safety mechanism|can be switched off/i);
  });
});

describe('terms', () => {
  it('covers licence, warranty, liability and payment', () => {
    const headings = TERMS.sections.map(s => s.heading.toLowerCase()).join(' ');
    expect(headings).toContain('licence');
    expect(headings).toContain('warranty');
    expect(headings).toContain('liability');
    expect(headings).toContain('payment');
  });

  it('says nothing is charged today', () => {
    const body = TERMS.sections.flatMap(s => s.paragraphs).join(' ');
    expect(body).toMatch(/currently free/i);
    expect(body).toMatch(/no payment details are collected/i);
  });
});
