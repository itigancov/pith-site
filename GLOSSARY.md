# Pith site

The landing site of Pith, a live-Markdown note app for macOS. The site reuses Pith's own terms; the canonical definitions are in the app repo's glossary (`itigancov/pith`, `GLOSSARY.md`). This file records how the site uses them and the few terms only the site has.

## Language

**Note**:
A single note: plain Markdown text that the user sees and edits as is.
_Avoid_: Document, file, page

**Panel**:
The window Pith shows over all apps when the user presses the Hotkey. In copy and in the hero it is the Panel, a capitalised noun.
_Avoid_: Window, popup, HUD

**Hotkey**:
The one shortcut that works from any app and shows or hides the Panel; ⌥Space by default. Written ⌥Space on the page, in key caps where it is a visual.
_Avoid_: Global shortcut, trigger

**Stack**:
All Notes not in the Trash, in the order they were created, that the user pages through (⌘N new, ⇧⌘[ / ⇧⌘] to page, ⌘1 for the latest).
_Avoid_: Notebook, list of notes

**Search**:
Finding Notes by any piece of their text (⌘F), with highlighted snippets.
_Avoid_: Find, filter

**Trash**:
The Notes the user has deleted, kept until restored or deleted for good. Moving a Note there shows an undo toast.
_Avoid_: Bin, archive, recently deleted

**Marker**:
The markup characters that stay in the text and are always visible (`#`, `**`, `- `). The live-Markdown demo keeps them visible: a heading is bold at the same size, its `#` dimmed.
_Avoid_: Syntax, delimiter

**Kit**:
The design-taste-frontend kit (stylesheets, scripts, motion layer, checkers) copied into `public/assets` and pinned in `scripts/kit-version`. It is the site's design system and is never edited.
_Avoid_: Theme, template, library

**Gate**:
The kit's `gate.mjs`, run in CI on every pull request. Its last line is `GATE: PASS`, `GATE: OPEN`, `GATE: FAIL n` or another status; PASS and OPEN allow a merge.
_Avoid_: Lint, audit

**Waiver**:
An entry in `.taste-skill/waivers.json` that excuses one gate finding, with a written reason. At most five.
_Avoid_: Ignore, suppression

**Release data**:
The latest Pith release (version, tag, zip URL, release URL, changelog URL) read from GitHub at build time. The only logic on the site.
_Avoid_: Version file, manifest
