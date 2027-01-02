import type { LayoutServerLoad } from './$types';

// Watch Together is open to everyone. It was gated to an Admin role no account
// holds, which read as a broken page rather than a locked one.
export const load: LayoutServerLoad = () => ({});
