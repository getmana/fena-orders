import { readFileSync } from 'node:fs';

// The repo-root .prettierrc.json holds the rules shared with the backend.
// Prettier uses only the nearest config file, so this one reads the shared
// rules and adds the frontend-only Tailwind plugin.
const shared = JSON.parse(
  readFileSync(new URL('../.prettierrc.json', import.meta.url), 'utf8'),
);

/** @type {import("prettier").Config} */
const config = {
  ...shared,
  // Must be the last plugin (see the plugin's README).
  plugins: ['prettier-plugin-tailwindcss'],
  // Tailwind v4: the CSS entry point that holds the theme.
  tailwindStylesheet: './src/app/globals.css',
  // Also sort classes passed to these helpers.
  tailwindFunctions: ['cn', 'cva'],
};

export default config;
