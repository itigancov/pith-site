// The browser-chrome colour (`<meta name="theme-color">`), light and dark.
// A meta tag cannot read a CSS custom property, so this is the one literal copy of the page ground
// (`--p-bg` in src/styles/tokens.css). Rule exception: tests/design.test.mjs fails when it drifts from the token.
export const themeColor = { light: '#e7e6e2', dark: '#161618' } as const;
