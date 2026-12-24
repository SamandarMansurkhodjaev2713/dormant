import { all, one, root } from './dom';

/** The menu: a vault drawer pulled out from the top edge. */
export function drawer(sound: (on: boolean) => void, knock: (open: boolean) => void): void {
  const box = one<HTMLDialogElement>('dialog.drawer');
  const pull = one<HTMLButtonElement>('[data-menu]');
  const moving = one('.box', box);

  let packed = false;
  /** Pictures of the drawer are fetched on the first sign of interest, not with the page. */
  const unpack = (): void => {
    if (packed) return;
    packed = true;
    // absolute, because changing the language moves the page to another folder
    const from = (path = ''): string => new URL(root() + path, location.href).href;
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

  const open = (): void => {
    unpack();
    box.inert = false;
    if (!box.open) box.showModal();
    // the closed state has to be laid out once, or there is nothing to slide from
    void moving.offsetWidth;
    box.classList.add('out');
    pull.setAttribute('aria-expanded', 'true');
    knock(true);
  };
  const shut = (): void => {
    box.classList.remove('out');
    pull.setAttribute('aria-expanded', 'false');
    knock(false);
    // shut before it had moved at all, there is no slide to wait for
    void Promise.allSettled(moving.getAnimations().map((a) => a.finished)).then(() => {
      if (box.open && !box.classList.contains('out')) box.close();
    });
  };
  pull.addEventListener('click', open);
  one('.shut', box).addEventListener('click', shut);
  box.addEventListener('cancel', (e) => {
    e.preventDefault();
    shut();
  });
  box.addEventListener('click', (e) => {
    if (e.target === box) shut();
  });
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

  const button = one<HTMLButtonElement>('.sound', box);
  button.addEventListener('click', () => {
    const on = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', String(on));
    one('span', button).textContent = (on ? button.dataset.on : button.dataset.off) ?? '';
    sound(on);
  });
}
