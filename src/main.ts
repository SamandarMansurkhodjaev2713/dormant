import { Sound } from './audio/sound';
import { adopt } from './ui/adopt';
import { one } from './ui/dom';
import { drawer } from './ui/drawer';
import { ear } from './ui/ear';
import { Home } from './ui/home';
import { language } from './ui/language';
import { catalogue, letters } from './ui/lists';
import { pass, type Place } from './ui/pass';

const html = document.documentElement;
const sound = new Sound();
let hold: (on: boolean) => void = () => undefined;
let seen: () => Place | undefined = () => undefined;

/** Each page returns what has to be written again when the language changes. */
const PAGES: Record<string, () => () => void> = {
  home: () => {
    const home = new Home(sound);
    hold = (on) => home.hold(on);
    seen = () => home.seed();
    // the first screen is painted before three.js is even asked for
    requestAnimationFrame(() => setTimeout(() => void home.open()));
    return () => home.reword();
  },
  catalogue: () => {
    catalogue();
    return catalogue;
  },
  letters: () => {
    letters();
    return letters;
  },
  adopt: () => adopt(sound),
  // the address nobody could find is written on the empty packet
  lost: () => {
    const what = decodeURIComponent(location.pathname.split('/').pop() ?? '').replace('.html', '');
    if (what) one('.empty b').textContent = what.slice(0, 22);
    return () => undefined;
  },
};

// Safari shows :active only on pages that listen for touches
document.addEventListener('touchstart', () => undefined, { passive: true });

const describe = PAGES[html.dataset.page ?? '']?.();
drawer(
  (open) => sound.drawer(open),
  (on) => hold(on),
);
ear(sound);
pass(() => seen());
language(
  () => describe?.(),
  () => sound.play('peel'),
);
