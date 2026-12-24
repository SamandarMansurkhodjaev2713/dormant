import type { Accession } from '../content/accessions';
import type { Drawing } from '../drawing/pen';
import type { Rime } from './needles';
import type { SeedData } from './seed-file';

export interface Plant {
  readonly seed: SeedData;
  readonly drawing: Drawing;
  /** Hoarfrost on the seed. A pressed plant has none. */
  readonly rime?: Rime;
}
export type Order = {
  readonly key: string;
  readonly a: Accession;
  readonly root: string;
  readonly light: boolean;
};
export type Answer = { readonly key: string; readonly plant?: Plant; readonly error?: string };

/** Draws plants and unpacks seeds on another thread, so the page never waits for either. */
export class Nursery {
  private readonly worker = new Worker(new URL('./nursery.worker.ts', import.meta.url), {
    type: 'module',
  });
  private readonly waiting = new Map<string, { done(p: Plant): void; fail(e: Error): void }>();
  private readonly grown = new Map<string, Promise<Plant>>();

  constructor(
    private readonly root: string,
    private readonly light: boolean,
  ) {
    this.worker.addEventListener('message', (e: MessageEvent<Answer>) => {
      const { key, plant, error } = e.data;
      const who = this.waiting.get(key);
      this.waiting.delete(key);
      if (plant) who?.done(plant);
      else who?.fail(new Error(error));
    });
  }
  /** Asked twice for the same accession, it answers with the same plant. */
  get(a: Accession): Promise<Plant> {
    let plant = this.grown.get(a.id);
    if (!plant) {
      plant = new Promise<Plant>((done, fail) => {
        this.waiting.set(a.id, { done, fail });
        this.worker.postMessage({
          key: a.id,
          a,
          root: this.root,
          light: this.light,
        } satisfies Order);
      });
      plant.catch(() => this.grown.delete(a.id));
      this.grown.set(a.id, plant);
      // two are enough: the one on the sheet and the next one
      for (const id of [...this.grown.keys()].slice(0, -2)) this.grown.delete(id);
    }
    return plant;
  }
  dispose(): void {
    this.worker.terminate();
  }
}
