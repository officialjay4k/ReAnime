import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// The db module reads a JSON file from disk; point it at a throwaway directory so
// a unit test never inspects (or disturbs) a developer's runtime data.
process.env.REANIME_DATA_DIR = mkdtempSync(join(tmpdir(), 'reanime-test-'));

// A developer shell exports DATABASE_URL, and `pgEnabled()` is nothing more than
// "is that variable set". Inherited, it pointed every fixture signup at the live
// document and the production member table grew by one probe per run. The store
// must not be reachable from a unit test at all: drop the credential before any
// server module is imported, and REANIME_TEST_STORE makes `pg.ts` refuse a URL
// that is bound later anyway.
delete process.env.DATABASE_URL;
delete process.env.PG_SCHEMA;
process.env.REANIME_TEST_STORE = '1';

// Fixtures sign up with `@example.test`, which registration rejects in production.
// The store is a temp directory, so the reserved domains are safe here.
process.env.ALLOW_TEST_EMAILS = '1';
