# Contributing to Vector Run

A change is ready when it comes with tests and every test passes.

```
npm install        # also turns on the git hooks
npm run check      # types and the rules tests: under a minute (runs before each commit)
npm test           # everything, in a real browser too: a few minutes (runs before each push)
npm run coverage   # how much of the code the tests reach
```

- **Rules of the game** (scores, saves, levels, goals, accounts): `tests/unit/`, with Vitest.
- **What a player sees or presses:** `tests/browser/`, with Playwright and the Chrome you have installed.
- **Many random levels at once:** `npm run check:levels`.

Accessibility is held to WCAG 2.2 AA: see `.claude/rules/accessibility.md`. Don't skip a hook or loosen a test to get a pass; fix the cause.

Say in the pull request what you tried by hand that the tests can't: a headset, a real phone, other browsers, a screen reader.
