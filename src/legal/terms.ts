import type { LegalDocument } from './types';

/** DRAFT terms of use. Deliberately short — the app has no accounts and no server. */
export const TERMS: LegalDocument = {
  id: 'terms',
  title: 'Terms of Use',
  isDraft: true,
  lastUpdated: 'DRAFT — not yet published',
  summary:
    'The rules for using DOPE. Short, because there is no account and no service behind it.',
  placeholders: [
    'Legal entity name and address',
    'Governing law and jurisdiction',
    'Contact email',
    'Review by a lawyer before publishing',
  ],
  sections: [
    {
      heading: 'Agreement',
      paragraphs: [
        'By using DOPE you agree to these terms. If you do not agree, please do not use the app. These terms are between you and [LEGAL ENTITY NAME].',
      ],
    },
    {
      heading: 'Licence',
      paragraphs: [
        'You are granted a personal, non-exclusive, non-transferable licence to use DOPE on devices you own or control, for your own non-commercial use. You may not copy, resell, reverse-engineer or redistribute the app except where the law expressly permits it.',
      ],
    },
    {
      heading: 'Your data is yours',
      paragraphs: [
        'Everything you enter stays on your device and remains yours. We claim no rights over it, and we never receive it. You are responsible for your own device backups; because nothing is stored on our side, we cannot recover data you delete or lose.',
      ],
    },
    {
      heading: 'Payment',
      paragraphs: [
        'DOPE is currently free and no payment details are collected. Paid plans may be introduced later. If they are, pricing and terms will be presented before any charge is made, and any purchase will be handled by Apple under Apple’s terms.',
      ],
    },
    {
      heading: 'No warranty',
      paragraphs: [
        'DOPE is provided "as is" and "as available", without warranties of any kind, express or implied, including fitness for a particular purpose. We do not promise that it will be uninterrupted, error-free, or that app blocking will always work as intended.',
      ],
    },
    {
      heading: 'Limitation of liability',
      paragraphs: [
        'To the fullest extent the law allows, we are not liable for any indirect, incidental or consequential loss arising from your use of DOPE, including lost data, lost time, missed commitments, or any outcome of relying on app blocking or on the Focus Score. Nothing in these terms limits liability that cannot lawfully be limited.',
      ],
    },
    {
      heading: 'Health',
      paragraphs: [
        'DOPE is not a medical or health product. Please read the Disclaimer, which forms part of these terms.',
      ],
    },
    {
      heading: 'Changes and termination',
      paragraphs: [
        'These terms may be updated; material changes will be surfaced in the app. You may stop using DOPE at any time by deleting it, which removes its data from your device.',
      ],
    },
    {
      heading: 'Governing law and contact',
      paragraphs: [
        'These terms are governed by the laws of [JURISDICTION]. Questions can be sent to [CONTACT EMAIL].',
      ],
    },
  ],
};
