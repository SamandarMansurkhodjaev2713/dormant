import type { Sound } from '../audio/sound';
import { read, write } from '../state/store';
import { one } from './dom';

/** The strip of the vault's recorder in the header: a flat line until somebody wants to hear the place. */
export function ear(sound: Sound): void {
  const button = one<HTMLButtonElement>('[data-sound]');
  const show = (on: boolean): void => button.setAttribute('aria-pressed', String(on));
  let later = 0;
  button.addEventListener('click', () => {
    const on = button.getAttribute('aria-pressed') !== 'true';
    show(on);
    write('sound', on);
    // to open the ear for the first time takes a computer a third of a second: the pen moves before that
    clearTimeout(later);
    later = window.setTimeout(() => {
      sound.toggle(on);
      if (on) sound.play('drip');
    }, 30);
  });
  // the choice is kept, but a page may only make a sound after it has been touched
  if (read('sound', false)) {
    show(true);
    const wake = new AbortController();
    for (const e of ['pointerup', 'keydown'])
      addEventListener(
        e,
        (at) => {
          wake.abort();
          if (!button.contains(at.target as Node)) sound.toggle(true);
          else sound.on = true;
        },
        { capture: true, signal: wake.signal },
      );
  }
  // wax answers wherever it is pressed
  document.addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest('.seal')) sound.play('stamp');
  });
  // a page that is left does not cut its sound off with a click
  document.addEventListener('click', (e) => {
    const link = (e.target as Element).closest('a[href]');
    if (link && !e.defaultPrevented && (link as HTMLAnchorElement).protocol.startsWith('http'))
      sound.leave();
  });
}
