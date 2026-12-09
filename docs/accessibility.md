# UI accessibility review

## Scope and approach

Pomas supports dark and light themes. The accessibility overrides are loaded after the main stylesheet and use dedicated semantic color tokens for important text, rather than relying on legacy palette aliases that also represent backgrounds.

The repeatable build check in `scripts/verify-a11y.mjs` computes WCAG relative-luminance contrast ratios from the actual literal foreground/background tokens used by the accessibility stylesheet and renderer theme tokens. It checks primary, secondary, tertiary, shortcut, and accent-navigation text in both themes, plus landing-page story text, feature and note surfaces, accent text, sign-in actions, and the authentication focus indicator. It also checks minimum font sizes for primary navigation, visible form labels, table headers, metric labels, keyboard shortcuts, and the status bar.

## Text-size policy

- Primary navigation: at least 12 px, with navigation raised to 13 px. Supported farm-form controls use concise visible placeholders while their associated labels remain available to assistive technology. Native date/time controls and controls that cannot safely use placeholders retain visible labels.
- Table headers and metric labels: at least 12 px.
- Shortcut hints: 12 px and secondary-text contrast; visually subordinate through muted color and compact treatment, not illegibility.
- Status bar and connection metadata: 11 px because they are secondary metadata, not primary workflow instructions.
- Decorative uppercase section kickers may remain smaller than body text only where they are not the sole carrier of meaning. They use the stronger secondary-text token.
- Form helper text remains 11 px as supplementary guidance. Important errors are 13 px and use the existing error color tokens.
- Independent binary settings use a labeled switch with an explicit keyboard focus indicator. Keep multi-select and submit-time form options as compact 16px checkboxes. Backup activation remains part of its existing Save form; its switch edits the pending form value until saved.
- In the signed-in application, theme preference switches are located in Settings → App, appearance & account. The landing and sign-in screens retain a theme selector before authentication.

WCAG contrast thresholds used by the checker are 4.5:1 for normal text. The current checked text pairs are not large-text exceptions. The 3:1 large-text allowance is therefore not used to excuse small labels.

## Skip navigation

The application shell places a `Skip to main content` link before the primary work-area and sidebar navigation in DOM order. It stays outside the normal visual layout until focused, then appears at the top of the window with a high-contrast focus outline. Activating it focuses the main landmark without changing the hash route, so the existing hash-based navigation does not interpret the skip action as a page change.

Keyboard-only smoke test:

1. Launch the app and sign in.
2. Press `Tab` once from the page's initial focus state. The first focusable control should be `Skip to main content`, visibly displayed.
3. Press `Enter`. Focus should move to the main content landmark; the URL hash and active page should remain unchanged.
4. Press `Tab` again and confirm focus continues from the main content rather than restarting at the primary navigation.
5. Repeat on Dashboard and Flocks (including a nested tab if useful). Confirm the link remains visually hidden when it is not focused and does not occupy layout space.

## Date-range control accessibility

The shared reporting-period control exposes a labeled preset selector, labeled start/end date inputs, an announced active-range summary, and an alert for invalid custom boundaries. Verify it with keyboard-only navigation: focus the preset selector, change a preset, tab through the start/end inputs, and confirm the invalid-range message is announced and remains visible when start date is after end date. The range selector must remain usable at the supported 1100×650 and 1366×768 desktop sizes.

## Required manual rendered review

The token check does not measure every live text node. To re-measure actual rendered text counts and computed styles, open DevTools in the running desktop app and paste the contents of `scripts/audit-rendered-ui.js` into the Console. Run it once with Light selected and again with Dark selected. Repeat at 1366×768 and 1100×700. Save the returned summary/counts with the release checklist. Do not reuse counts from a previous build.

The browser-console audit reports visible text nodes measured, contrast failures, essential-text contrast failures, text below 12 px, and essential text below 12 px. Review each example rather than blindly enlarging decorative labels.

Automated token checks are a guardrail, not a substitute for checking the actual rendered app. Before release, run `npm run dev` and review both Light and Dark themes at 1366×768 and 1100×700. Check Dashboard, Flocks, Daily Work, Feed & Stock, Health, Production, Sales & Money, Reports, and Settings.

Verify:
- Main navigation labels are readable and keyboard shortcuts are visible without competing with the labels.
- Placeholder-first form fields retain programmatic accessible names after values are entered; native date/time controls retain visible labels. Placeholder text, select prompts, helper text, and validation errors are legible in both themes.
- Status, warning, critical, and error messages remain distinguishable in both themes.
- Tables, metric cards, tabs, and focus indicators remain legible without clipping or horizontal layout damage.
- Keyboard-only navigation has a visible focus indicator and logical Tab order.

## Exceptions and limitations

The small status bar and helper text remain 11 px because they are secondary/supporting content. They are not exempt from contrast checks: the semantic secondary text token is checked against both dark and light surfaces. Decorative icons and non-text separators are not text-contrast pairs; their non-text contrast and meaning should be checked during manual review.

The script measures the semantic color tokens and verifies specified CSS rules. It does not launch Electron, inspect computed browser styles, or count every text node at runtime. Do not report the whole UI as WCAG-conformant solely because this check passes. Record the actual manual results before release.


## Owner-approved theme decision (2026-10-27)

This section supersedes any earlier palette decision. Pomas uses deep teal `#1A4D5C` and golden yellow `#F4B41A` as its brand colours.

- Light mode uses white surfaces. Deep teal is used for primary actions, headings, and accent text. Gold is reserved for fills, indicators, and focus accents; never use gold text on white.
- Dark mode uses black `#000000` and near-black `#0A0A0A` surfaces, off-white body text, and gold accents. Teal is limited to fills and borders that do not carry text; never use teal text on black.
- Primary buttons use white text on teal in light mode and black text on gold in dark mode.
- Warning, critical, and error colours remain semantically distinct from the brand palette.
- Use semantic CSS tokens for colour roles. Do not add per-screen hardcoded colour values.
- Landing, sign-in, and first-run owner-setup screens use the shared --auth-* token family. Verify the story panel, release highlights, form controls, focus states, and primary action in Light and Dark. Keep the theme preference switches available before authentication.
- The external `theme-init.js` script runs in the document head before the renderer module and styles, preventing a saved Light/Dark preference from flashing the default theme. `scripts/verify-production-renderer.mjs` checks that the bootstrap is included and ordered before the renderer entry.
- Preserve Auto, Light, and Dark preferences. Auto follows the operating system colour scheme.
- The theme preference controls expose “Follow system appearance” and “Dark appearance” as accessible switches. In Auto mode, the dark switch is disabled and reflects the system's current appearance; turning Auto off retains that appearance. Light and Dark remain explicit, immediately applied preferences.
- Keep the signed-in theme controls in Settings → App, appearance & account, not in the application top bar.
- `scripts/verify-a11y.mjs` checks approved theme tokens and WCAG 2.2 AA normal-text contrast pairs. Automated token checks do not replace rendered UI review.

Manual pre-launch review remains required at 1366×768 and 1100×650 in Auto, Light, and Dark. Record each check as not run until it is actually performed.


## Dashboard attention and severity contrast

Dashboard attention cards are content surfaces, not primary actions. Keep them on the theme's neutral raised panel surface with the primary readable text token; exclude `.attention-item` from global primary-button styling. The warning, critical, and error severity badges each use their own semantic foreground/background token pair, with at least 4.5:1 contrast for normal text in both Light and Dark themes. Hover and keyboard focus may change the card border, but must not turn the card into a gold-filled button.

The automated `scripts/verify-a11y.mjs` check covers dashboard attention text on its card surface and checks that attention cards are excluded from primary-button styling. Manually inspect dashboard warning, critical, and error examples in Light and Dark themes before release; automated token checks do not prove rendered UI behavior.
