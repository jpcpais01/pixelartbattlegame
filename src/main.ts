// Boot: ?lab runs the effects lab; otherwise the game app.
import { runLab } from './dev';
import { startApp } from './app';

const canvas = document.getElementById('gl') as HTMLCanvasElement;
document.body.style.cssText = 'margin:0;background:#07060d;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none';
canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100dvh;display:block;image-rendering:pixelated';
const ui = document.getElementById('ui')!;
ui.style.cssText = 'position:fixed;inset:0;pointer-events:none';

const q = new URLSearchParams(location.search);
if (q.has('lab')) await runLab(canvas);
else await startApp(canvas, ui);
