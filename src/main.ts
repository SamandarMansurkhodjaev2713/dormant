import { Sound } from './audio/sound';
import { adopt } from './ui/adopt';
import { drawer } from './ui/drawer';
import { Home } from './ui/home';
import { language } from './ui/language';
import { catalogue, letters } from './ui/lists';

const html = document.documentElement;
const sound = new Sound();
const knock = (open: boolean): void => sound.knock(open);

/** Each page returns what has to be written again when the language changes. */
const PAGES: Record<string, () => () => void> = {
  home: () => {
    const home = new Home(sound);
    // the first screen is painted before three.js is even asked for
    requestAnimationFrame(() =>
      setTimeout(() => void home.open().catch(() => html.classList.add('flat'))),
    );
    return () => home.describe();
  },
  catalogue: () => {
    catalogue();
    return catalogue;
  },
  letters: () => {
    letters();
    return letters;
  },
  adopt: () => adopt(knock),
};

const describe = PAGES[html.dataset.page ?? '']?.();
drawer((on) => sound.toggle(on), knock);
language(() => describe?.());
