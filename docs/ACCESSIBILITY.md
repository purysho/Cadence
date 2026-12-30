# Accessibility statement

Cadence aims to be usable by teachers with a range of access needs in busy classrooms. This statement describes measures implemented in version 0.1.0 and, just as importantly, what has **not** yet been verified. It is not a claim of conformance with WCAG 2.2.

## Measures implemented

- **Language and structure:** the document declares `lang="en-GB"`. Pages use headings, landmarks, lists, tables with headers, labelled form controls and descriptive button text.
- **Skip link:** a “Skip to content” link is the first focusable element and moves focus to the main region.
- **Keyboard operation:** navigation, tabs, dialogs, score controls and forms are operable by keyboard. The workbench supports arrow keys and `0` for marking, and `Delete`/`Backspace` to clear to not yet recorded. Shortcuts are ignored in text fields and while a dialog is open.
- **Dialog behaviour:** modal dialogs move focus inside on open, close on `Escape`, keep the background inert and restore focus when closed.
- **Visible focus:** interactive controls use a high-contrast coral focus outline through `:focus-visible`.
- **Status messages:** save state, score readouts, totals, import previews and toast notifications use live regions so changes can be announced. Validation errors use alert or error roles.
- **Reduced motion:** `prefers-reduced-motion: reduce` disables smooth scrolling, transitions and animations.
- **Colour and text:** statuses are labelled with text as well as colour. Body text uses a dark ink on warm paper background. Controls have visible labels; icons are decorative unless separately labelled.
- **Touch targets:** the workbench and navigation use large tap targets and a single-column small-screen layout; a phone-width screenshot is included in the repository.
- **No timing traps:** the session timer is a convenience only. It never auto-submits, auto-finalises or changes a mark, and can be paused or reset.

## Known limitations and unverified areas

- **No formal audit:** an automated accessibility audit (for example axe), a manual WCAG 2.2 AA checklist and a documented keyboard-only audit have **not** been run for this release candidate.
- **No screen-reader verification:** VoiceOver, NVDA, JAWS and TalkBack sessions have **not** been run. Live-region behaviour and the tab/dialog semantics are designed for assistive technology but remain unverified with real users.
- **Single-browser automation:** Playwright end-to-end tests run in Chromium desktop. Firefox, Safari/WebKit, mobile browser automation, high-contrast/forced-colours mode and 200%/400% zoom reflow have not been tested.
- **Drag, pointer and touch:** the app avoids essential drag-only interactions, but touch and stylus use have not been manually tested on physical devices.
- **Colour contrast:** the palette was chosen for contrast, but no third-party contrast audit or full measurement of every hover, disabled and muted-text combination is recorded. Some small muted text or disabled controls may fall below AA contrast at small sizes.
- **Generated reports:** student and blank-sheet HTML reports use semantic headings, lists and print styles without scripts or remote assets. Their printed and PDF accessibility, reading order in screen readers, and school-specific accessibility adjustments have not been verified.
- **Cognitive load:** plain language and step-by-step help are used, but no user testing with teachers or learners with cognitive or learning differences has been completed.

## Practical guidance for schools

- Check the installed app on the exact device, browser and assistive technology you intend to use before relying on it for assessment.
- For a learner who needs a printed or enlarged mark sheet, use the blank mark-sheet HTML export and apply the school’s usual document accessibility adjustments.
- If a learner needs extra time, rest breaks or a modified task, record approved arrangements using the built-in absent/excused status or the session notes; Cadence does not police accommodations or infer reasons from missing marks.
- Report accessibility barriers to the project maintainer with the browser, device, assistive technology and steps involved. Do not include real learner data in a bug report.

## Verification status

| Area | Status |
| --- | --- |
| Semantic structure, labelled controls, focus styles, reduced-motion CSS | Implemented in source |
| Keyboard marking shortcuts and dialog focus management | Implemented in source; basic operation exercised by browser flows |
| Automated axe or similar audit | NOT RUN |
| Manual keyboard-only end-to-end audit | NOT RUN |
| NVDA / JAWS / VoiceOver / TalkBack test | NOT RUN |
| Forced-colours and zoom/reflow audit | NOT RUN |
| Native screen-reader user testing | NOT RUN |
