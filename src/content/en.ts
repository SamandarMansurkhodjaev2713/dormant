import type { SeedName } from './accessions';

export interface Species {
  readonly name: string;
  readonly place: string;
  readonly note: string;
}

export const en = {
  lang: 'en' as 'en' | 'ru',
  locale: 'en-GB',
  title: 'Dormant. A seed bank you can look after',
  description:
    'Dormant keeps rare plants alive as sleeping seeds at minus eighteen. Take one into your care for €8 a month and watch it grow on this sheet, one real day at a time.',
  other: { lang: 'ru', label: 'Русский' },
  skip: 'Skip to taking a seed into care',
  menu: {
    open: 'Drawer',
    close: 'Close the drawer',
    label: 'Contents of the drawer',
    sheet: 'The sheet',
    catalogue: 'Twelve seeds',
    adopt: 'Into care',
    vault: 'The vault',
    letters: 'Your letters',
    sound: 'Sound',
    on: 'on',
    off: 'off',
  },
  care: 'Take it into care, €8 a month',
  day: 'Day',
  acts: {
    seed: {
      title: 'This seed has been asleep since {year}.',
      text: 'It is alive. We are a small seed bank, and we keep rare plants cold, dry and waiting. Take one into your care and it grows on this sheet at the speed of the real plant.',
      turn: 'Turn it with your hand. Click, and it wakes.',
      turnLabel: 'The seed. Turn it with the arrow keys, press Enter to wake it',
      another: 'Another seed',
    },
    root: {
      day: 2,
      title: 'The root goes first.',
      text: 'Straight down, looking for water. From above you would think nothing had happened.',
    },
    hair: {
      day: 4,
      title: 'One hair, one cell.',
      text: 'Every hair on a root is a single cell. This is where a plant drinks.',
    },
    soil: {
      title: 'The part nobody sees.',
      text: 'Our work is like that too. The vault sits at minus eighteen. Every ten years we wake a few seeds from each drawer, count the roots and write the number down.',
    },
    stem: {
      day: 6,
      title: 'It comes up backwards.',
      text: 'The stem breaks the soil bent double, so the first leaves are dragged through unhurt. Then it straightens.',
    },
    today: {
      day: 9,
      title: 'This is as far as the ink goes.',
      text: 'We sowed your sheet eight days before you came. Ink has already grown. Pencil is still to come, and every day a little more of it turns to ink.',
      passed: 'The ink has already passed this point.',
    },
    leaf: {
      day: 39,
      title: 'Now it feeds itself.',
      text: 'Without a keeper the ink stops at this leaf. The first thirty-nine days are free.',
    },
    wait: {
      day: 69,
      title: 'Then, for weeks, nothing much.',
      text: 'Somebody has to stay interested. For €8 a month one accession stays cold, dry and counted.',
    },
    bud: {
      day: 129,
      title: 'A bud, and rain.',
      text: 'A letter comes each time the drawing changes, so you never have to check. People check anyway.',
    },
    flower: { day: 159, title: 'We saved the colour for this.', text: 'It lasts about a day.' },
    again: {
      day: 189,
      title: 'And it is a seed again.',
      text: 'Counted, dried, back to minus eighteen.',
      ask: 'The drawer needs a name.',
      name: 'Name for the drawer',
      hint: 'Up to 18 letters',
      close: 'Close the drawer',
      shut: 'Closed. The label says {name}.',
      nobody: 'Nobody yet',
    },
  },
  inked: 'in ink since {date}',
  penned: 'pencil for now, ink on {date}',
  today: 'today, {date}',
  label: {
    number: 'No.',
    collected: 'Collected',
    viable: 'woke at the last test',
    size: 'True length',
    mm: 'mm',
  },
  foot: {
    line: 'Dormant is an invented seed bank. The species are real. The numbers, places and keepers are examples.',
    mail: 'keepers@dormant.example',
  },
  lost: {
    title: 'Nothing came up.',
    text: 'We sowed this address and waited. The packet is still here, but there is no page in it.',
    back: 'Back to the sheet',
    doc: 'Nothing came up. Dormant',
  },
  catalogue: {
    doc: 'Twelve seeds. Dormant',
    title: 'Twelve seeds, all at one scale.',
    text: 'The bean really is that much bigger than the bellflower. Point at a seed to bring it under the lens. Open one, and the sheet grows that plant instead.',
    free: 'free',
    kept: 'kept by {by}',
    waking: 'being woken for {by}',
    yours: 'yours',
    bar: '5 mm',
  },
  adopt: {
    doc: 'Into care. Dormant',
    title: 'Put your name on a drawer.',
    text: '€8 a month keeps one accession cold, dry and counted. The ink on your sheet goes on past day 39, and we write to you each time it does.',
    seed: 'Which seed',
    name: 'Name for the drawer',
    nameHint: 'Up to 18 letters. A child’s name is fine, or a cat’s.',
    mail: 'Where to send the letters',
    gift: 'It is a present',
    to: 'Who is it for?',
    terms:
      '€8 today and then once a month. Stop whenever you like: the drawing stays as it was on that day.',
    demo: 'This is a demo. Nothing is charged and nothing is sent, so please leave real card details out of it.',
    send: 'Seal it, €8 a month',
    busy: 'The wax is setting',
    decline: 'Make the payment fail, to see what happens',
    errors: {
      seed: 'This one already has a keeper. {free} are still free.',
      name: 'The drawer needs a name. Initials will do.',
      mail: 'We need an address for the letters, like anna@example.com.',
      to: 'Whose name goes on the first letter?',
      pay: 'The card was declined. Nothing was charged and the seed is still yours to take.',
    },
    doneTitle: 'It is in your care.',
    done: 'Drawer {id}, {latin}. The label says {name}. Today it is on day {day}, and we will write when something changes.',
    doneGift: 'Drawer {id}, {latin}. The label says {name}, and the first letter goes to {to}.',
    see: 'See your sheet',
    undo: 'Undo this demo',
    nobody: 'Nobody yet',
  },
  vault: {
    doc: 'The vault. Dormant',
    title: 'It is very quiet in here.',
    text: 'One room under a hill, two walls of steel drawers, and a compressor you stop hearing after a minute.',
    facts: [
      {
        figure: '-18',
        unit: '°C',
        text: 'At this temperature a dry seed ages many times more slowly than on a shelf. Nobody has yet waited long enough to say exactly how many.',
      },
      {
        figure: '5',
        unit: '%',
        text: 'The water left in a seed after drying. Any more and the ice would tear it from the inside.',
      },
      {
        figure: '10',
        unit: 'years',
        text: 'Between one test and the next. We wake a small handful, count the roots and write the number on the card.',
      },
    ],
    source: 'The storage conditions follow the FAO genebank standards. The room is made up.',
  },
  letters: {
    doc: 'Your letters. Dormant',
    title: 'What has happened so far.',
    text: 'Everything on your sheet that is already ink. The next line is in pencil.',
    stages: {
      1: 'We put the seed on wet paper.',
      2: 'A root.',
      4: 'Root hairs, and a stem still under the soil.',
      6: 'Two seed leaves, a little muddy.',
      9: 'The first true leaves.',
      39: 'It feeds itself now.',
      69: 'A stem you could tie a label to.',
      99: 'Two side shoots.',
      129: 'A bud.',
      159: 'It is in flower. Come today.',
      189: 'It has set seed. We are counting.',
    } as Record<number, string>,
    sampleTitle: 'A letter looks like this',
    sample: [
      'Your seed put out its third leaf on Tuesday. It is 84 mm long and leans to the left, away from the lamp. We have not told it that it is a weed.',
      'Next month, if nothing goes wrong, a stem.',
    ],
    signed: 'The keepers',
  },
  species: {
    agrostemma: {
      name: 'Corn cockle',
      place: 'Gotland, Sweden',
      note: 'It once grew in every field of rye. Clean seed grain drove it out.',
    },
    papaver: {
      name: 'Prickly poppy',
      place: 'Kakheti, Georgia',
      note: 'The smallest of the red poppies. Its petals fall the day they open.',
    },
    lathyrus: {
      name: 'Grass pea',
      place: 'Tigray, Ethiopia',
      note: 'It still crops in a drought that kills the rest of the field.',
    },
    triticum: {
      name: 'Einkorn',
      place: 'Kastamonu, Türkiye',
      note: 'One of the first wheats anyone sowed. One grain to each spikelet.',
    },
    campanula: {
      name: 'Spreading bellflower',
      place: 'Tartu, Estonia',
      note: 'Seeds like dust. Several thousand of them weigh one gram.',
    },
    adonis: {
      name: 'Pheasant’s eye',
      place: 'Teruel, Spain',
      note: 'Red with a black centre, once sold in bunches as a field flower.',
    },
    linum: {
      name: 'Flax',
      place: 'Trakai, Lithuania',
      note: 'Linen and oil paint both begin here.',
    },
    centaurea: {
      name: 'Cornflower',
      place: 'Uckermark, Germany',
      note: 'The brush on the seed opens and shuts with the damp and walks it into the soil.',
    },
    faba: {
      name: 'Martock bean',
      place: 'Somerset, England',
      note: 'A medieval field bean, kept going by one village.',
    },
    silene: {
      name: 'Sand catchfly',
      place: 'Landes, France',
      note: 'It lives on open sand and leaves when the grass arrives.',
    },
    fagopyrum: {
      name: 'Buckwheat',
      place: 'Tolmin, Slovenia',
      note: 'Not a wheat at all. Its cousins are sorrel and rhubarb.',
    },
    malva: {
      name: 'Musk mallow',
      place: 'Antrim, Ireland',
      note: 'The seeds sit in a ring, like a cut cheese.',
    },
  } as Record<SeedName, Species>,
};
export type Content = typeof en;
