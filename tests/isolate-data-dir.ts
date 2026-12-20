import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// The db module reads a JSON file from disk; point it at a throwaway directory so
// a unit test never inspects (or disturbs) a developer's runtime data.
process.env.REANIME_DATA_DIR = mkdtempSync(join(tmpdir(), 'reanime-test-'));

// Fixtures sign up with `@example.test`, which registration rejects in production.
// The store is a temp directory, so the reserved domains are safe here.
process.env.ALLOW_TEST_EMAILS = '1';
