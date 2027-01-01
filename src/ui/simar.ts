/* simar-ui's (npm) script, one part at a time: a part asks for these three helpers and hands over what it does, which is run only on the elements it's
   given. The rest of its script (tooltips, a buzz on every button, watching the page) would only get in the game's way. */
export type Enhance = (claim: (sel: string) => Element[]) => void;
export const parts: Record<string, Enhance> = {};

const CHEVRON = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m6 9 6 6 6-6"/></svg>';
(window as unknown as { SimarUI: unknown }).SimarUI = {
  internal: {
    el(tag: string, cls: string, into?: Element) {
      const e = document.createElement(tag);
      e.className = cls;
      into?.append(e);
      return e;
    },
    /* (the dropdown's arrow is the only one these parts ask for) */
    icon: () => CHEVRON,
    register: (name: string, f: Enhance) => void (parts[name] = f),
  },
};
