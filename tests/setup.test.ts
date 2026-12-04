import { describe, expect, it } from 'vitest';
import { sv } from '../src/content/sv';
import { REPORT_URL } from '../src/config';

// M0 smoke test: the toolchain runs. Physics tests (brief §5.1) arrive in M1.
describe('project setup', () => {
  it('has the Swedish site title', () => {
    expect(sv.site.title).toBe('Maskhål');
  });
  it('has a REPORT_URL placeholder', () => {
    expect(REPORT_URL).toMatch(/^https:\/\//);
  });
});
