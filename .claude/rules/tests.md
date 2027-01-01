# Every change comes with tests

Chris, 2027-01-01: "going forward, everything gets tests."

- A change to `src/`, `worker/` or a page comes with a change to `tests/`, in the same commit. A bug fix starts with a test that fails because of the bug.
- Rules of the game (scores, saves, levels, goals, accounts) go in `tests/unit/` (Vitest). Anything a player sees or presses goes in `tests/browser/` (Playwright, real Chrome).
- A new boss, flight, menu or page is added to the lists at the top of the browser tests. They check that it loads, runs without errors and, for menus and pages, is accessible.
- Test what the player gets, not how the code does it. Check that a new test can fail: break the code on purpose, once.
- Every test passes before a commit. Never loosen a test, switch a rule off or use `--no-verify`; fix the cause.
- Say what tests can't tell: whether a fight is fun or fair, a real headset, real phones, Safari and Firefox, screen readers.
