/**
 * What this build is, so a deployment can be compared against the source.
 *
 * A deploy once left production on a build from weeks earlier while main kept
 * moving, and nothing in the app could tell: the health probe said UP, the pages
 * rendered, and the only symptom was a visitor whose cached HTML asked for chunks
 * the worker no longer served. The commit and the build time make "is the live
 * worker the code in this checkout" a question with an answer.
 *
 * Injected by vite.config.ts at build time; the fallbacks are for `vite dev` and
 * for a test process, where neither is meaningful.
 */
export const BUILD_COMMIT: string = __BUILD_COMMIT__;
export const BUILD_TIME: string = __BUILD_TIME__;

export const buildInfo = () => ({ commit: BUILD_COMMIT, built_at: BUILD_TIME });
