/**
 * Project pages whose film has sound (the page marks it data-sound at build time, from the file
 * itself: lib/media.ts). Opened by a click on this site (view project, a chapter's frame, Next
 * project), the film starts from its first frame with sound as the page-change panel lifts, plays
 * through once with sound, then loops on silently. The sound button beside Watch turns it on or off
 * at any time, and what the visitor picks there stays until they change it. Leaving through a link
 * fades the sound out under the panel rather than cutting it.
 *
 * Browsers decide whether sound may start before a click on the page itself. Chrome and Edge count
 * the click on the page before, on the same site; Safari and Firefox don't, and nor does any browser
 * for a page opened from a link elsewhere, a reload or a typed address. Then the film plays muted, as
 * it always did, and the button shows the sound as off, one click from on.
 */
import { openedByClick } from './page-transition';

/** How long the sound takes to fade out as the panel covers the page (the panel takes 750 ms). */
const FADE_MS = 600;

export function initCaseSound(): void {
  const video = document.querySelector<HTMLVideoElement>('[data-case-media] video[data-sound]');
  const button = document.querySelector<HTMLButtonElement>('[data-sound-toggle]');
  if (!video || !button) return;
  const withSound = openedByClick();

  // True while the sound came on by itself for the first play-through, not by the visitor's choice.
  let auto = false;

  const show = () => button.setAttribute('aria-pressed', String(!video.muted));
  video.addEventListener('volumechange', show);
  show();

  const playMuted = () => {
    auto = false;
    video.loop = true;
    video.muted = true;
    video.play().catch(() => {});
  };

  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    if (!withSound) return playMuted();
    auto = true;
    // One play-through with sound: 'ended' below takes over from there.
    video.loop = false;
    video.muted = false;
    video.play().catch(playMuted);
  };
  // As the panel lifts (or straight away without one); the timer covers a page whose transition script failed.
  window.addEventListener('page:reveal', start, { once: true });
  setTimeout(start, 2500);

  video.addEventListener('ended', () => {
    if (auto) {
      auto = false;
      video.muted = true;
    }
    video.loop = true;
    video.play().catch(() => {});
  });

  button.addEventListener('click', () => {
    auto = false;
    stopFade();
    video.volume = 1;
    video.muted = !video.muted;
    if (video.paused) video.play().catch(() => {});
  });

  // ---- Leaving: fade the sound out under the panel (phones that fix the volume just cut it) ----
  let fading = 0;
  const stopFade = () => cancelAnimationFrame(fading);
  window.addEventListener('page:leave', () => {
    if (video.muted || video.paused) return;
    const from = video.volume;
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / FADE_MS);
      video.volume = from * (1 - k);
      if (k < 1) fading = requestAnimationFrame(step);
    };
    fading = requestAnimationFrame(step);
  });

  // Back to this page from the next one, restored as it was left: carry on muted at full volume.
  window.addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    stopFade();
    video.volume = 1;
    playMuted();
  });
}
