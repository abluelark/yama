import { beforeEach, describe, expect, it, vi } from 'vitest';

const scrobble = vi.hoisted(() => vi.fn<(id: string, startedAt: number) => Promise<void>>());
vi.mock('../api/client', () => ({ subsonicApi: { scrobble } }));

const { PlayTracker } = await import('./playTracker');

const song = { id: 's1', title: 'Song' };

describe('PlayTracker', () => {
  beforeEach(() => {
    scrobble.mockReset();
    scrobble.mockResolvedValue(undefined);
  });

  it('reports once after half the track', () => {
    const tracker = new PlayTracker();
    tracker.begin(song);
    tracker.progress(59, 120);
    expect(scrobble).not.toHaveBeenCalled();
    for (let position = 60; position <= 120; position += 1) tracker.progress(position, 120);
    expect(scrobble).toHaveBeenCalledTimes(1);
    expect(scrobble.mock.calls[0][0]).toBe('s1');
  });

  it('never retries, because gonic may have saved the play before failing', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    scrobble.mockRejectedValue(new Error('HTTP 500'));
    const tracker = new PlayTracker();
    tracker.begin(song);
    tracker.progress(100, 120);
    await vi.waitFor(() => expect(console.warn).toHaveBeenCalled());
    tracker.progress(120, 120);
    expect(scrobble).toHaveBeenCalledTimes(1);
  });

  it('counts only listening after a seek or a resumed position', () => {
    const tracker = new PlayTracker();
    tracker.begin(song);
    tracker.seek(100);
    tracker.progress(120, 120);
    expect(scrobble).not.toHaveBeenCalled();
  });
});
