import { subsonicApi } from '../api/client';
import { queryClient } from '../api/queryClient';
import { queryKeys } from '../api/queries';
import type { Song } from '../api/types';

const MAX_REQUIRED_SECONDS = 240;

/** Report a play after half the track or four minutes of listening. Seeking does not count. */
export class PlayTracker {
  private track?: Song;
  private startedAt = 0;
  private lastPosition = 0;
  private listened = 0;

  begin(track: Song): void {
    this.track = track;
    this.startedAt = Date.now();
    this.lastPosition = 0;
    this.listened = 0;
  }

  reset(): void {
    this.track = undefined;
  }

  seek(position: number): void {
    this.lastPosition = position;
  }

  progress(position: number, duration: number): void {
    if (!this.track) return;
    this.listened += Math.max(0, position - this.lastPosition);
    this.lastPosition = position;
    const required = duration > 0 ? Math.min(duration / 2, MAX_REQUIRED_SECONDS) : MAX_REQUIRED_SECONDS;
    if (this.listened < required) return;

    const { id } = this.track;
    this.track = undefined;
    void this.submit(id, this.startedAt);
  }

  /**
   * Submit exactly once. gonic counts submission=false calls as plays too, and it may return an
   * error after saving the play, so a separate "now playing" call or a retry would double-count.
   */
  private async submit(id: string, startedAt: number): Promise<void> {
    try {
      await subsonicApi.scrobble(id, startedAt);
    } catch (error) {
      console.warn('The play could not be fully reported.', error);
    } finally {
      await queryClient.invalidateQueries({ queryKey: queryKeys.recentAlbums });
    }
  }
}
