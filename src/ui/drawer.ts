import { all, file, one } from './dom';

/** The menu: a vault drawer pulled out from the top edge. */
export function drawer(
  knock: (open: boolean) => void,
  /** The drawer covers the page from its first move to its last. */
  cover: (on: boolean) => void,
): void {
  const box = one<HTMLDialogElement>('dialog.drawer');
  const pull = one<HTMLButtonElement>('[data-menu]');
  const moving = one('.box', box);

  let packed = false;
  /** Pictures of the drawer are fetched on the first sign of interest, not with the page. */
  const unpack = (): void => {
    if (packed) return;
    packed = true;
    // absolute, because changing the language moves the page to another folder
    const from = (path = ''): string => file(path);
    for (const s of all<HTMLSourceElement>('source', box)) s.srcset = from(s.dataset.srcset);
    for (const i of all<HTMLImageElement>('img', box)) {
      i.src = from(i.dataset.src);
      void i.decode().catch(() => undefined);
    }
    box.classList.add('ready');
  };
  for (const e of ['pointerenter', 'focus', 'pointerdown'] as const)
    pull.addEventListener(e, unpack);
  addEventListener('load', () => setTimeout(unpack, 3500), { once: true });

  const stops = all('.packet, .shut', box);
  let since = 0;
  const open = (e: MouseEvent): void => {
    unpack();
    box.inert = false;
    since = e.timeStamp;
    if (!box.open) box.showModal();
    // the closed state has to be laid out once, or there is nothing to slide from
    void moving.offsetWidth;
    box.classList.add('out');
    // Safari leaves the focus outside when it was the mouse that opened it, and may need a frame to agree
    const enter = (): void => {
      if (!box.contains(document.activeElement)) stops[0]?.focus({ preventScroll: true });
    };
    enter();
    requestAnimationFrame(enter);
    pull.setAttribute('aria-expanded', 'true');
    knock(true);
    cover(true);
  };
  const shut = (): void => {
    box.classList.remove('out');
    pull.setAttribute('aria-expanded', 'false');
    knock(false);
    // shut before it had moved at all, there is no slide to wait for
    const home = Promise.allSettled(moving.getAnimations().map((a) => a.finished));
    // a browser may put a movement off, but the page has to be free again
    void Promise.race([home, new Promise((go) => setTimeout(go, 900))]).then(() => {
      if (box.classList.contains('out')) return;
      cover(false);
      if (box.open) box.close();
    });
  };
  pull.addEventListener('click', open);
  one('.shut', box).addEventListener('click', shut);
  box.addEventListener('cancel', (e) => {
    e.preventDefault();
    shut();
  });
  box.addEventListener('click', (e) => {
    // the second half of a double click is not a wish to close it
    if (e.target === box && e.detail < 2 && e.timeStamp - since > 450) shut();
  });
  // The focus goes round inside the drawer and never leaves it. Safari would step over every link
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || !box.classList.contains('out')) return;
    const at = stops.indexOf(document.activeElement as HTMLElement);
    const to = stops[e.shiftKey ? (at < 1 ? stops.length : at) - 1 : (at + 1) % stops.length];
    to?.focus({ preventScroll: true });
    // if it would not take the focus, the browser finds the way by itself
    if (document.activeElement === to) e.preventDefault();
  });
  // the sheet underneath stays where it was
  box.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });

  // on a touch screen the drawer goes with the finger, and is pushed home when it has been moved far enough
  let grip: { y: number; at: number; now: number } | undefined;
  box.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') grip = { y: e.clientY, at: e.timeStamp, now: 0 };
  });
  box.addEventListener('pointermove', (e) => {
    if (!grip) return;
    grip.now = Math.min(0, e.clientY - grip.y);
    if (grip.now > -8) return;
    moving.style.transition = 'none';
    moving.style.transform = `translateY(${grip.now}px)`;
  });
  const release = (e: PointerEvent): void => {
    if (!grip) return;
    const { now, at } = grip;
    grip = undefined;
    if (now > -8) return;
    moving.style.removeProperty('transition');
    // from where the finger left it, not from where it was when it was open
    void moving.offsetWidth;
    moving.style.removeProperty('transform');
    box.addEventListener('click', (c) => c.stopImmediatePropagation(), {
      capture: true,
      once: true,
      signal: AbortSignal.timeout(60),
    });
    if (now < -70 || -now / Math.max(1, e.timeStamp - at) > 0.45) shut();
  };
  box.addEventListener('pointerup', release);
  box.addEventListener('pointercancel', release);
  box.addEventListener('close', () => {
    box.inert = true;
    pull.focus({ preventScroll: true });
  });
  for (const link of all<HTMLAnchorElement>('.packet', box))
    link.addEventListener('click', (e) => {
      if (link.getAttribute('aria-current')) {
        e.preventDefault();
        shut();
      }
    });
}
