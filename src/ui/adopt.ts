import type { Sound } from '../audio/sound';
import { type Accession, ACCESSIONS, accession } from '../content/accessions';
import { care, choose, current, inkedDay, keep, release } from '../state/sheet';
import { read } from '../state/store';
import { Cabinet, clear, complain, retell } from './cabinet';
import { calm, one, put } from './dom';

type Errors = Record<'seed' | 'name' | 'mail' | 'to' | 'pay', string>;

/** Taking a seed into care. Everything happens in this browser, and the page says so. */
export function adopt(sound: Sound): () => void {
  const form = one<HTMLFormElement>('form.adopt');
  const done = one('.done');
  const cabinet = new Cabinet();
  const field = (name: string): HTMLInputElement => one<HTMLInputElement>(`[name=${name}]`, form);
  const send = one<HTMLButtonElement>('button[type=submit]', form);
  let finished: { id: string; name: string; to: string } | undefined;

  const mine = current();
  // whoever comes from a seed that is taken is offered one that is not
  const start =
    mine.state === 'free' || care(mine)
      ? mine
      : ACCESSIONS.find((a) => a.state === 'free' && !care(a));
  field('seed').value = (start ?? mine).id;
  field('name').value = read('name', '');
  cabinet.name(field('name').value);
  const chosen = one<HTMLImageElement>('.chosen', form);
  const show = (): void => {
    chosen.src = chosen.src.replace(/seed-\w+/, `seed-${accession(field('seed').value).seed}`);
    cabinet.near(accession(field('seed').value).seed);
  };
  show();
  field('seed').addEventListener('change', show);
  field('name').addEventListener('input', () => cabinet.name(field('name').value));
  field('gift').addEventListener(
    'change',
    () => (one('.for', form).hidden = !field('gift').checked),
  );

  /** The form gives way to what it was for. The same is shown to a keeper who comes back later. */
  const turn = (kept: boolean): void => {
    document.documentElement.classList.toggle('kept', kept);
    form.hidden = kept;
    done.hidden = !kept;
  };
  const describe = (): void => {
    if (!finished) return;
    const a = accession(finished.id);
    const line = one('.lead', done);
    line.textContent = put((finished.to ? line.dataset.gift : line.dataset.self) ?? '', {
      ...finished,
      latin: a.latin,
      day: inkedDay(a),
    });
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    clear(form);
    const errors = JSON.parse(form.dataset.errors ?? '{}') as Errors;
    const a = accession(field('seed').value);
    const name = field('name').value.trim();
    const wrong: (keyof Errors)[] = [];
    if (a.state !== 'free' && !care(a)) wrong.push('seed');
    if (!name) wrong.push('name');
    if (!/^\S+@\S+\.\S{2,}$/.test(field('mail').value.trim())) wrong.push('mail');
    if (field('gift').checked && !field('to').value.trim()) wrong.push('to');
    for (const w of wrong) complain(form, w, errors[w]);
    if (wrong[0]) {
      sound.play('refuse');
      one<HTMLElement>(`#${wrong[0]}`, form).focus();
      return;
    }
    const label = one('span', send);
    const words = label.textContent;
    const { lang } = document.documentElement;
    label.textContent = send.dataset.busy ?? '';
    send.setAttribute('aria-disabled', 'true');
    form.classList.add('busy');
    setTimeout(
      () => {
        // the language may have changed while the bank was thinking
        if (document.documentElement.lang === lang) label.textContent = words;
        send.removeAttribute('aria-disabled');
        form.classList.remove('busy');
        if (field('decline').checked) {
          field('decline').checked = false;
          sound.play('refuse');
          complain(form, 'pay', errors.pay);
          one<HTMLElement>('#pay-error', form).focus();
          return;
        }
        finished = { id: a.id, name, to: field('gift').checked ? field('to').value.trim() : '' };
        choose(a);
        keep(a, name);
        describe();
        turn(true);
        // the long form is gone, and what is left of the page starts at its top
        scrollTo({ top: 0, behavior: 'instant' });
        done.focus({ preventScroll: true });
        cabinet.seal(true);
        sound.drawer(false);
        setTimeout(() => sound.play('done'), 620);
        void cabinet.shut(true);
      },
      calm.matches ? 0 : 1100,
    );
  });
  /** Opens a drawer for the form again. */
  const reopen = (a: Accession): void => {
    finished = undefined;
    field('seed').value = a.id;
    show();
    turn(false);
    cabinet.seal(false);
    sound.drawer(true);
    void cabinet.shut(false);
    field('name').focus({ preventScroll: true });
  };
  one('.undo', done).addEventListener('click', () => {
    const a = accession(finished?.id);
    release(a);
    reopen(a);
  });
  one('.more', done).addEventListener('click', () => {
    reopen(ACCESSIONS.find((a) => a.state === 'free' && !care(a)) ?? accession(finished?.id));
  });

  // who keeps this seed already finds the drawer shut, with the name on it. Otherwise it comes out for them
  const kept = care(mine);
  if (kept) {
    finished = { id: mine.id, name: kept.name, to: '' };
    describe();
    turn(true);
    cabinet.name(kept.name);
    cabinet.seal(true);
  } else setTimeout(() => void cabinet.shut(false), calm.matches ? 0 : 420);
  return () => {
    describe();
    retell(form);
    show();
    cabinet.name(field('name').value);
  };
}
