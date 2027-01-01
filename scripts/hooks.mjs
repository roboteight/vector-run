// Turns on the repo's git hooks (.githooks/: quick checks before a commit, the full suite before a push).
// Run by `npm install` (the prepare script). Outside a git checkout, such as an install from the registry,
// it does nothing.
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';

try {
  if (existsSync('.githooks') && execSync('git rev-parse --is-inside-work-tree', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() === 'true') {
    execSync('git config core.hooksPath .githooks');
  }
} catch { /* not a git checkout: nothing to do */ }
