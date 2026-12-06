/** Worker pool that renders views band by band in parallel. */
import { Worker } from 'node:worker_threads';
import os from 'node:os';
import { allocG, mergeG, type GBuf, type View } from './render';
import type { Job } from './worker';
import type { SceneParams } from './scene';

export class Pool {
  workers: Worker[] = [];
  private idle: Worker[] = [];
  private queue: { job: Job; res: (g: GBuf) => void }[] = [];
  private pending = new Map<number, (g: GBuf) => void>();
  private nextId = 1;
  constructor(n = Math.max(1, Math.min(4, os.cpus().length - 1))) {
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL('./worker.ts', import.meta.url));
      w.on('message', (m: { id: number; g: GBuf }) => {
        const r = this.pending.get(m.id)!;
        this.pending.delete(m.id);
        this.idle.push(w);
        this.pump();
        r(m.g);
      });
      w.on('error', (e) => { console.error('worker error', e); process.exit(1); });
      this.workers.push(w);
      this.idle.push(w);
    }
  }
  private pump() {
    while (this.idle.length && this.queue.length) {
      const w = this.idle.pop()!;
      const q = this.queue.shift()!;
      this.pending.set(q.job.id, q.res);
      w.postMessage(q.job);
    }
  }
  private run(job: Omit<Job, 'id'>): Promise<GBuf> {
    return new Promise((res) => {
      this.queue.push({ job: { ...job, id: this.nextId++ }, res });
      this.pump();
    });
  }
  async render(params: SceneParams, view: View, sel: { layers?: string[]; names?: string[]; noShadow?: boolean; reflectY?: number }, band = 6): Promise<GBuf> {
    const full = allocG(view.w, view.h);
    const jobs: Promise<void>[] = [];
    for (let y = 0; y < view.h; y += band) {
      const rows = Math.min(band, view.h - y);
      jobs.push(this.run({ params, view, y0: y, rows, ...sel }).then((g) => mergeG(full, g)));
    }
    await Promise.all(jobs);
    return full;
  }
  close() {
    for (const w of this.workers) w.terminate();
  }
}
