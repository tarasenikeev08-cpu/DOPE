import React from 'react';
import { TERMS } from '../../../legal';
import { LegalDocumentView } from '../components/LegalDocumentView';

export function TermsScreen() {
  return <LegalDocumentView document={TERMS} />;
}
