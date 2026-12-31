import type { LayoutServerLoad } from './$types';

/** News is public: the list and article pages (and their API) need no session.
 *  This layout stays as an explicit pass-through so future news-scoped
 *  server work has one home. */
export const load: LayoutServerLoad = () => ({});
