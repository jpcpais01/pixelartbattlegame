/** Map bake worker: builds the scene once per param set and renders row bands on request. */
import { parentPort } from 'node:worker_threads';
import { renderRows, PPU, GROUND, HEIGHT, DY, DZ, type Obj, type View } from './render';
import { buildScene, type SceneParams } from './scene';

export interface Job {
  id: number;
  params: SceneParams;
  view: View;
  y0: number;
  rows: number;
  layers?: string[];
  names?: string[];
  noShadow?: boolean;
  /** render the reflection seen in a water plane at this height */
  reflectY?: number;
}

let cacheKey = '';
let objs: Obj[] = [];

parentPort!.on('message', (j: Job) => {
  const key = JSON.stringify(j.params);
  if (key !== cacheKey) { objs = buildScene(j.params); cacheKey = key; }
  const L = j.layers ? new Set(j.layers) : null;
  const Nm = j.names ? new Set(j.names) : null;
  const g = renderRows(objs, j.view, j.y0, j.rows, {
    primary: (o) => (L ? L.has(o.layer) : true) && (Nm ? Nm.has(o.name) : true),
    noShadow: j.noShadow,
    ray: j.reflectY === undefined ? undefined : (px, py) => {
      const wy = j.reflectY!;
      const X = (px + 0.5 - j.view.ax) / PPU, Q = (py + 0.5 - j.view.ay) / PPU;
      const z = (Q + wy * HEIGHT) / GROUND;
      return [X, wy + 0.002, z, 0, -DY, DZ, 9];
    },
  });
  parentPort!.postMessage({ id: j.id, g });
});
