import type { LegalDocument } from './types';

/**
 * DRAFT disclaimer.
 *
 * This is the document that matters most for App Store review. Apple scrutinises
 * anything that looks like a health or medical claim, and "dopamine detox" reads
 * like one at a glance. The copy therefore states plainly, more than once, that
 * the Focus Score is computed from the user's own logged behaviour and is not a
 * physiological measurement.
 */
export const DISCLAIMER: LegalDocument = {
  id: 'disclaimer',
  title: 'Disclaimer',
  isDraft: true,
  lastUpdated: 'DRAFT — not yet published',
  summary:
    'DOPE is a self-management tool. It is not a medical device and makes no health claims.',
  placeholders: [
    'Legal entity name',
    'Review by a lawyer before publishing',
    'Confirm wording against App Store Review Guideline 1.4.1 (medical claims)',
  ],
  sections: [
    {
      heading: 'DOPE is not a medical or health app',
      paragraphs: [
        'DOPE is a productivity and self-management tool. It is not a medical device, it is not a clinical instrument, and it does not provide medical, psychological or therapeutic advice.',
        'Nothing in DOPE diagnoses, treats, cures, prevents or monitors any disease, disorder or condition.',
      ],
    },
    {
      heading: 'The Focus Score is a behavioural index',
      paragraphs: [
        'The Focus Score is a number between 0 and 100 calculated from information you give DOPE and actions you take in it. Its inputs are: how much of your routine you completed, how long you spent in focus sessions, and the focus and urge ratings you entered yourself. How often a blocked app was opened will become an input when blocking is available; it is not one today.',
        'It is a summary of your own logged behaviour and nothing more. It does not measure dopamine, neurotransmitters, brain activity, or any other physiological or neurological quantity, and it is not capable of doing so. No sensor is involved.',
        'The score is not validated against any clinical scale, and should not be read as an assessment of your health, attention, cognition or wellbeing. Comparing it between people is meaningless.',
      ],
    },
    {
      heading: 'About the phrase "dopamine detox"',
      paragraphs: [
        'DOPE is built around a popular self-improvement practice commonly called a "dopamine detox". The name is widely used but is not a clinical or scientific term, and the practice is not a recognised medical treatment. DOPE uses the idea as a framing for reducing compulsive phone use — not as a biological claim.',
      ],
    },
    {
      heading: 'Not a substitute for professional help',
      paragraphs: [
        'If you are concerned about compulsive technology use, your mood, your mental health, substance use, or any other health matter, please speak to a qualified professional. Do not use DOPE in place of that, and do not change any treatment on the basis of anything it shows you.',
      ],
    },
    {
      heading: 'Not for emergencies',
      paragraphs: [
        'DOPE cannot help in a crisis and does not monitor you. If you are in distress or at risk of harming yourself, contact your local emergency services or a crisis line immediately.',
      ],
    },
    {
      heading: 'Blocking is not a safety mechanism',
      paragraphs: [
        'App blocking, once available, is a helpful piece of friction and nothing stronger. It can be switched off, worked around, or removed at any time, and it may fail. Do not rely on it for anything where failure would matter.',
      ],
    },
    {
      heading: 'Your data is only as good as what you enter',
      paragraphs: [
        'Statistics in DOPE are built from your own self-reported check-ins and from what the device records. They may be incomplete or inaccurate — days you skip simply have no data, and DOPE does not fill those gaps in with estimates.',
      ],
    },
  ],
};
