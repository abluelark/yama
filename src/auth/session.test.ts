import { beforeAll, describe, expect, it, vi } from 'vitest';

// The module reads the page's configuration as it loads.
let session: typeof import('./session');
beforeAll(async () => {
  vi.stubGlobal('window', {});
  session = await import('./session');
});

describe('session', () => {
  it('matches the token example of the Subsonic specification', () => {
    expect(session.createSession('ann', 'sesame', 'c19b2d')).toEqual({
      user: 'ann', salt: 'c19b2d', token: '26719a1196d2a940705a59634eb18eab',
    });
  });

  it('keeps no password', () => {
    expect(JSON.stringify(session.createSession('ann', 'sesame'))).not.toContain('sesame');
  });

  it('ignores damaged saved sessions', () => {
    expect(session.parseSession('{')).toBeUndefined();
    expect(session.parseSession('null')).toBeUndefined();
    expect(session.parseSession('{"user":"ann"}')).toBeUndefined();
    expect(session.parseSession('{"user":"ann","salt":"s","token":"t"}')).toEqual({ user: 'ann', salt: 's', token: 't' });
  });
});
