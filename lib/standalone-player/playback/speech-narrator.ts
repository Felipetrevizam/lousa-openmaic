import { BrowserSpeechPlayer } from '@/lib/audio/browser-speech-player';
import type { StepControl } from './pause-gate';

/** Speaks lines without audio through the browser's own speech synthesis. */
export class SpeechNarrator {
  constructor(
    private readonly lang?: string,
    private readonly player = new BrowserSpeechPlayer(),
  ) {}

  /**
   * Resolves `true` once the line was spoken to its end (or the step was
   * cancelled), and `false` when no sound ever started (no voice installed,
   * speech refused), so the reading timer paces the line instead.
   */
  speak(text: string, control: StepControl): Promise<boolean> {
    const { signal, gate } = control;
    if (signal.aborted) return Promise.resolve(true);
    return new Promise<boolean>((resolve) => {
      let started = false;
      const finish = (spoken: boolean) => {
        unsubscribe();
        signal.removeEventListener('abort', onAbort);
        resolve(spoken);
      };
      const onAbort = () => {
        this.player.stop();
        finish(true);
      };
      const unsubscribe = gate.subscribe((paused) =>
        paused ? this.player.pause() : this.player.resume(),
      );
      signal.addEventListener('abort', onAbort, { once: true });
      this.player.onStart(() => {
        started = true;
      });
      this.player.onEnded(() => finish(started));
      void this.player.play(text, { locale: this.lang }).then((accepted) => {
        if (!accepted && !signal.aborted) finish(false);
      });
      if (gate.paused) this.player.pause();
    });
  }
}
