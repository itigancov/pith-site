# Astro and the taste kit as the design system

The site is Astro (static output) with Tailwind, and the design-taste-frontend kit is its design system: `system.css`, the tokens, the motion layer and the checkers, copied unedited into `public/assets` and loaded as plain files. Pith's colours and radii go through the kit's `brand` command (not a dealt palette); the page kind is `software`, radius `soft`. Client JS is zero by default; React islands only for the hero animation, if CSS alone cannot do it, and the copy button.

Why: the page is one screen of words per section and real product UI. Astro ships HTML and no framework runtime. The kit comes with a checker and a finish gate that run in a real browser, so "looks made for this product" is a CI result and not an opinion. Pinning the kit's commit (`scripts/kit-version`) keeps the gate reproducible.

shadcn is not installed as a system, and React Bits is added only on demand: a single primitive (a tooltip for "Copied") may be copied in and restyled to the kit's tokens, and at most one or two React Bits components, each passing the gate. Nothing that fades sections in on scroll.

Rules this sets:

- Kit files are never edited (the gate's `kit-edited` fails the build). Page CSS goes after the kit's links.
- Tailwind carries the prefix `tw:` and sits in a cascade layer below the kit. The kit and Tailwind both define `start-7`, `grid` and similar; an unprefixed utility silently moved the hero's grid.
- The kit has no dark mode. Dark is the same `--p-*` tokens swapped under `prefers-color-scheme: dark`, from the system setting only; the checkers run light only, so dark is looked at with `shoot.mjs --dark`.
- The base path is an environment variable (`SITE_BASE`) read in one config file, because the gate serves its build at `/`.
- CI arms the gate (it is off until armed), vendors the kit by cloning it at the pinned commit, and reads the gate's last line: `GATE: PASS` or `GATE: OPEN` passes. The kit's own exit code is not used, since it exits 1 on OPEN.
- A finding that cannot be fixed without breaking the spec is waived in `.taste-skill/waivers.json` with a reason, five at most.

Rejected:

- **A component library (shadcn as the base).** A second design system next to the kit; the gate would judge the kit's rules against another system's markup.
- **A dealt palette and the kit's Google type pairing as is.** Pith has its own colours and uses the macOS system font inside the Panel; only the page chrome uses a kit pairing (Geist).
