/* The VR edition is play.html built again with the VR renderer (`vite build --mode vr`) into dist/.vr, so it can't
   overwrite the ordinary game; move it next to the other pages as dist/vr.html, served at /vr. */
import { renameSync, rmSync } from 'node:fs';

renameSync('dist/.vr/play.html', 'dist/vr.html');
rmSync('dist/.vr', { recursive: true, force: true });
console.log('Moved the VR edition to dist/vr.html.');
