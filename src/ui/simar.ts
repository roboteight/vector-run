/* simar-ui's (npm) script: its small core, and the parts that are imported after it. Each part runs only on what it's given, and nothing
   starts by itself: no tooltips (ui/tip.ts has them), no buzz on every button, no watching the page. */
import '../../node_modules/simar-ui/dist/parts/core-small.min.js';

/* (the one icon these parts ask the page for: the dropdown's arrow) */
document.body.insertAdjacentHTML('afterbegin', '<svg hidden><symbol id="i-chevron-down" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></symbol></svg>');
/** bring simar-ui's controls in here to life (each only once, however often this is asked) */
export const enhance = (scope: ParentNode = document) => (window as unknown as { SimarUI: { init(s: ParentNode): void } }).SimarUI.init(scope);
