import type { LegalDocument } from './types';

/**
 * DRAFT privacy policy.
 *
 * Written against what the code actually does, audited at the time of writing:
 *  - no `fetch`, XMLHttpRequest, WebSocket or any HTTP call anywhere in src/
 *  - no analytics, crash-reporting, advertising or attribution dependency
 *  - op-sqlite is opened with `open()` (a local file), never `openRemote`
 *  - soundwave audio is bundled via `require()`, with no remote URLs
 *  - no Linking, Share, Clipboard or network permission requests in src/
 *  - the ONLY permissions the app declares are the microphone and speech
 *    recognition used by dictation, which is forced on-device and keeps no
 *    audio — see ios/DOPE/DictationEngine.swift
 *
 * Re-audit before publishing, and again whenever a dependency is added.
 */
export const PRIVACY_POLICY: LegalDocument = {
  id: 'privacy',
  title: 'Privacy Policy',
  isDraft: true,
  lastUpdated: 'DRAFT — not yet published',
  summary:
    'DOPE keeps everything on your device. There is no account, no sync, and no analytics.',
  placeholders: [
    'Legal entity name and address',
    'Contact email for privacy enquiries',
    'Governing jurisdiction',
    'Review by a lawyer before publishing',
  ],
  sections: [
    {
      heading: 'The short version',
      paragraphs: [
        'DOPE stores your data in a database on your own device and nowhere else. There is no DOPE account to create, no server that receives your entries, and no third-party analytics, advertising or crash-reporting service in the app.',
        'We cannot see your journal, your routine, your listening time or your Focus Score, because none of it is sent to us.',
      ],
    },
    {
      heading: 'What DOPE stores on your device',
      paragraphs: [
        'All of the following is held in a local database inside the app’s private storage:',
      ],
      bullets: [
        'Daily check-ins: mood, focus and urge ratings, trigger tags, and an optional note you type or dictate.',
        'Your routine: the blocks you configure, and which ones you tick off each day.',
        'Focus sessions: when you started and stopped playing a soundwave, and which track.',
        'A per-day count of attempts to open a blocked app. A count only — never which app.',
        'Practices: the ones you take on or turn down, and how each day of them went.',
        'Computed Focus Scores and the inputs each one was derived from.',
        'App settings, and the answers you gave during onboarding.',
        'For the home-screen widget: a small copy of your latest score, today’s routine count and one short line of text. It never includes journal text, ratings or tags.',
      ],
    },
    {
      heading: 'What DOPE does not do',
      paragraphs: [
        'To be specific about the absences, since they are the point:',
      ],
      bullets: [
        'No account, sign-in, email address or identifier of any kind.',
        'No cloud sync and no backup to us. We do not operate a server that your app talks to.',
        'No analytics, telemetry, usage statistics, crash reporting or advertising SDKs.',
        'No access to your contacts, photos, camera or location. The microphone is used only while you are dictating a journal entry, and only then — see “Dictation” below.',
        'No selling or sharing of personal data, because we do not receive any.',
      ],
    },
    {
      heading: 'Blocking apps, and Apple’s Screen Time',
      paragraphs: [
        'App blocking is not available in this version of DOPE. When it arrives it will be built on Apple’s Screen Time APIs, and it is worth being clear about how that works.',
        'When you choose apps or categories to block, Apple’s own picker handles the selection and hands DOPE an opaque token. DOPE can store that token and ask the system to apply it, but it cannot read it: the app genuinely cannot tell which apps you chose. That restriction is enforced by Apple, not promised by us.',
        'Separately, the broad categories you pick inside DOPE’s own screens — "Social", "Games" and so on — are stored on your device as your stated intent, so your choices survive between launches.',
      ],
    },
    {
      heading: 'Dictation',
      paragraphs: [
        'You can speak a journal entry instead of typing it. When you do, DOPE uses the microphone and Apple’s speech recognition to turn what you say into text.',
        'Apple’s speech recognition can work in two ways: on your device, or by sending the audio to Apple’s servers. DOPE forces the on-device path and nothing else. Your voice is not sent to Apple, to us, or to anyone.',
        'On-device recognition is not available for every language or on every device. Where it is not available, DOPE switches dictation off and tells you so. It does not quietly fall back to sending the audio away — that is the whole reason the setting is forced rather than preferred.',
        'The recording itself is never written down. Audio goes from the microphone straight into the recogniser and is gone; there is no file, no buffer kept afterwards, and nothing to delete. Only the text reaches the journal, and only when you tap save. You can edit or clear it first.',
      ],
      bullets: [
        'Microphone: used only while the Listening panel is open, never in the background.',
        'Speech recognition: forced to on-device; dictation is disabled rather than sent off the device.',
        'Audio: never saved, not even temporarily.',
        'Text: becomes an ordinary, editable part of your journal entry, stored on this device like anything else you type.',
      ],
    },
    {
      heading: 'Device backups',
      paragraphs: [
        'If you back up your device to iCloud or to a computer, Apple’s backup may include DOPE’s database along with the rest of your apps. That backup is handled by Apple under Apple’s terms and is not something DOPE controls or can read.',
      ],
    },
    {
      heading: 'Deleting your data',
      paragraphs: [
        'Settings → Delete my data erases every record listed above, immediately and permanently. It cannot be undone, and we hold no copy to restore from. A backup of your device made earlier may still contain it; see “Device backups” above.',
        'Deleting the app from your device also removes its database.',
      ],
    },
    {
      heading: 'Children',
      paragraphs: [
        'DOPE is not directed at children under 13, and we do not knowingly collect anything from them. As stated above, we do not collect personal data from anyone.',
      ],
    },
    {
      heading: 'Changes to this policy',
      paragraphs: [
        'If DOPE ever starts sending data off your device — for example if optional sync is added — this policy will be updated and the change will be made clear in the app before it takes effect. It will not happen silently.',
      ],
    },
    {
      heading: 'Contact',
      paragraphs: [
        'Questions about this policy can be sent to [CONTACT EMAIL]. The data controller is [LEGAL ENTITY NAME, ADDRESS].',
      ],
    },
  ],
};
