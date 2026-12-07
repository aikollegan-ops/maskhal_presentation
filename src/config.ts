/** Site-wide configuration. Edvin fills in REPORT_URL when the report is online. */
export const REPORT_URL = 'https://example.invalid/rapport'; // TODO(Edvin): link to the report
/** False while REPORT_URL is the placeholder: report links are then hidden. */
export const REPORT_READY = !REPORT_URL.includes('example.invalid');

/** Design tokens for the chosen "Ljusringen" style. Keep in sync with src/style.css. */
export const THEME = {
  background: '#12151d',
  accent: '#e3c48f',
} as const;
