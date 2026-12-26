/**
 * The floating reference picture (spec §4): shown or hidden by a button, moved by
 * its header, resized by its corner handle, kept inside the stage.
 */
export interface ReferencePanel {
  setImage(img: CanvasImageSource, w: number, h: number): void;
  toggle(show?: boolean): void;
  readonly shown: boolean;
}

export function makeReferencePanel(onToggle: (shown: boolean) => void): ReferencePanel {
  const $ = (id: string) => document.getElementById(id)!;
  const panel = $('ref') as HTMLDivElement;
  const head = $('ref-head');
  const handle = $('ref-size');
  const stage = $('stage');
  const img = $('ref-img') as HTMLCanvasElement;
  let aspect = 1.5;

  const keepInside = () => {
    const s = stage.getBoundingClientRect();
    const w = Math.min(Math.max(160, panel.offsetWidth), s.width - 16);
    panel.style.width = `${w}px`;
    const left = Math.min(Math.max(0, panel.offsetLeft), s.width - w);
    const top = Math.min(Math.max(0, panel.offsetTop), s.height - 60);
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
    panel.style.right = 'auto';
  };

  // Drag by the header (not its checkbox or close button).
  head.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('button, label')) return;
    e.preventDefault();
    head.setPointerCapture(e.pointerId);
    const sx = e.clientX - panel.offsetLeft, sy = e.clientY - panel.offsetTop;
    const move = (m: PointerEvent) => {
      panel.style.left = `${m.clientX - sx}px`;
      panel.style.top = `${m.clientY - sy}px`;
      panel.style.right = 'auto';
      keepInside();
    };
    const up = () => {
      head.removeEventListener('pointermove', move);
      head.removeEventListener('pointerup', up);
      head.removeEventListener('pointercancel', up);
    };
    head.addEventListener('pointermove', move);
    head.addEventListener('pointerup', up);
    head.addEventListener('pointercancel', up);
  });

  // Resize by the corner: width follows the pointer, height follows the picture.
  handle.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    handle.setPointerCapture(e.pointerId);
    const startX = e.clientX, startW = panel.offsetWidth;
    if (panel.style.right !== 'auto') {
      panel.style.left = `${panel.offsetLeft}px`;
      panel.style.right = 'auto';
    }
    const move = (m: PointerEvent) => {
      panel.style.width = `${startW + m.clientX - startX}px`;
      keepInside();
    };
    const up = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', up);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  });

  window.addEventListener('resize', () => {
    if (!panel.hidden) keepInside();
  });

  const api: ReferencePanel = {
    setImage(source, w, h) {
      aspect = w / h;
      // A copy at a modest size: enough for a large panel, cheap to scale.
      img.width = 960;
      img.height = Math.round(960 / aspect);
      img.getContext('2d')!.drawImage(source, 0, 0, img.width, img.height);
    },
    toggle(show = panel.hidden === true) {
      panel.hidden = !show;
      if (show) keepInside();
      onToggle(show);
    },
    get shown() {
      return !panel.hidden;
    },
  };
  $('ref-close').addEventListener('click', () => api.toggle(false));
  return api;
}
