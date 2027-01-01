declare module 'virtual:simar-tooltips' {
  /** returns the tooltips it made */
  export function enhanceTooltips(scope: { querySelectorAll(sel: string): Iterable<Element> }): HTMLElement[];
  export function listenForTooltips(): void;
}

/* (all that vite.config.ts needs of it) */
declare module 'node:fs' {
  export function readFileSync(file: URL, as: 'utf8'): string;
}
