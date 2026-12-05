/** Map bake worker: builds the scene once per param set and renders row bands on request. */
import { parentPort } from 'node:worker_threads';
import { renderRows, type Obj, type View } from './render';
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
  });
  parentPort!.postMessage({ id: j.id, g });
});
