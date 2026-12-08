/**
 * Legal documents are DATA, not JSX.
 *
 * The copy can then be edited, reviewed and diffed without touching a
 * component, and it can be asserted on in tests — which matters for claims
 * that have to stay true to what the code does.
 */
export type LegalSection = {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
};

export type LegalDocument = {
  id: 'privacy' | 'terms' | 'disclaimer';
  title: string;
  /** Shown as a banner until a lawyer has signed this off. */
  isDraft: boolean;
  lastUpdated: string;
  /** One or two lines above the body. */
  summary: string;
  sections: LegalSection[];
  /**
   * Things that MUST be filled in before this ships. Surfaced in the UI while
   * the document is a draft, so an unfilled blank cannot quietly reach the
   * App Store.
   */
  placeholders: string[];
};
