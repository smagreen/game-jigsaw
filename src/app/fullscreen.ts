/**
 * The ⛶ Full screen button. Uses the Fullscreen API (prefixed on older Safari).
 * Hidden where the browser can't do it (iPhone) and when the game is already
 * running as a home-screen app, which has no browser bars anyway.
 */
type FsDoc = Document & {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

export function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/**
 * `onLostFullscreen` is called when full screen ends without the button (on
 * the iPad, Safari ends it on a swipe down from the top edge; a page can't
 * stop that).
 */
export function setUpFullscreen(button: HTMLButtonElement, onLostFullscreen?: () => void): void {
  const doc = document as FsDoc;
  const root = document.documentElement as FsEl;
  const enabled = doc.fullscreenEnabled || doc.webkitFullscreenEnabled === true;
  button.hidden = !enabled || isStandalone();
  if (button.hidden) return;

  const current = () => doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
  let was = false;
  let leaving = false; // the button asked to leave
  const update = () => {
    const on = current() !== null;
    if (was && !on && !leaving) onLostFullscreen?.();
    was = on;
    leaving = false;
    document.body.classList.toggle('fullscreen', on);
    button.setAttribute('aria-pressed', String(on));
    button.textContent = on ? '⛶ Exit full screen' : '⛶ Full screen';
    button.title = on ? 'Leave full screen' : 'Full screen';
  };
  document.addEventListener('fullscreenchange', update);
  document.addEventListener('webkitfullscreenchange', update);

  button.addEventListener('click', async () => {
    try {
      if (current()) {
        leaving = true;
        await (doc.exitFullscreen ? doc.exitFullscreen() : doc.webkitExitFullscreen?.());
      } else {
        await (root.requestFullscreen ? root.requestFullscreen() : root.webkitRequestFullscreen?.());
      }
    } catch {
      // The browser said no (e.g. not allowed here): nothing to undo.
    }
    update();
  });
  update();
}
