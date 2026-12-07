/**
 * Blocker intent — and the seam the real Screen Time picker drops into.
 *
 * WHY THIS IS A PLACEHOLDER, NOT A FAKE PICKER
 * The real blocker is a native Swift module built on Apple's FamilyControls /
 * ManagedSettings APIs (build step 11). Three constraints make it impossible to
 * approximate here, and dishonest to mock:
 *
 *  1. It needs the Family Controls entitlement, which Apple grants by manual
 *     review. Until then the picker cannot be presented at all.
 *  2. It only runs on a real device — there is no simulator support.
 *  3. `FamilyActivityPicker` returns OPAQUE TOKENS. The app can store them and
 *     hand them back to the system, but it can never read which apps they
 *     refer to. A convincing-looking list of the user's apps would therefore be
 *     a lie about what DOPE can see, and would set the wrong expectation about
 *     a privacy guarantee Apple actually enforces.
 *
 * So onboarding captures INTENT at the level Apple does expose — its built-in
 * content categories — and says plainly that blocking is switched on later.
 *
 * HOW STEP 11 DROPS IN
 * Implement `BlockerPicker` over the native module, export it as
 * `screenTimeBlockerPicker`, and return it from `getBlockerPicker()`. The
 * onboarding screen calls `picker.present()` and stores whatever comes back;
 * it does not care which implementation answered. Category intent keeps its
 * meaning either way: it is what the user told US, and it is all the app will
 * ever be able to read, so step 11 uses it to pre-seed the native picker.
 */

export type BlockerCategoryId =
  | 'social'
  | 'short_video'
  | 'games'
  | 'entertainment'
  | 'news'
  | 'shopping';

export type BlockerCategory = {
  id: BlockerCategoryId;
  label: string;
  /** Roughly the Apple ActivityCategory this maps to in step 11. */
  appleCategory: string;
};

export const BLOCKER_CATEGORIES: readonly BlockerCategory[] = [
  { id: 'social', label: 'Social', appleCategory: 'Social Networking' },
  { id: 'short_video', label: 'Short video', appleCategory: 'Entertainment' },
  { id: 'games', label: 'Games', appleCategory: 'Games' },
  {
    id: 'entertainment',
    label: 'Entertainment',
    appleCategory: 'Entertainment',
  },
  { id: 'news', label: 'News', appleCategory: 'News' },
  { id: 'shopping', label: 'Shopping', appleCategory: 'Shopping' },
];

export function isBlockerCategoryId(value: string): value is BlockerCategoryId {
  return BLOCKER_CATEGORIES.some(category => category.id === value);
}

/** Everything the app is allowed to know about a blocking selection. */
export type BlockerSelection = {
  /** Category intent the user expressed in DOPE's own UI. */
  categories: BlockerCategoryId[];
  /**
   * True once the system picker has actually run and a selection is stored in
   * ManagedSettings. The app still cannot read what is in it.
   */
  hasSystemSelection: boolean;
};

export const EMPTY_BLOCKER_SELECTION: BlockerSelection = {
  categories: [],
  hasSystemSelection: false,
};

export interface BlockerPicker {
  readonly kind: 'placeholder' | 'screen-time';
  /**
   * False until the native module ships AND the Family Controls entitlement is
   * approved. The UI uses this to decide whether to offer the real picker or
   * explain that blocking is configured later.
   */
  readonly isAvailable: boolean;
  /** Presents the picker and resolves with the resulting selection. */
  present(current: BlockerSelection): Promise<BlockerSelection>;
}

/**
 * The stand-in used until step 11. It presents nothing and simply passes the
 * category intent straight through, so the calling screen's code path is the
 * same one the real picker will use.
 */
export const placeholderBlockerPicker: BlockerPicker = {
  kind: 'placeholder',
  isAvailable: false,
  async present(current) {
    return { ...current, hasSystemSelection: false };
  },
};

/**
 * Returns the active picker. Step 11 changes this one function body; no screen
 * code changes.
 */
export function getBlockerPicker(): BlockerPicker {
  return placeholderBlockerPicker;
}
