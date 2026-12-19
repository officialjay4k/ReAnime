import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
const [hallRes, meRes] = await Promise.all([
fetch('/api/v1/chess/tables').catch(() => null),
fetch('/api/v1/chess/me').catch(() => null)
]);
const hall = hallRes && hallRes.ok ? await hallRes.json() : null;
const me = meRes && meRes.ok ? await meRes.json() : { table: null, active: null };
return { hall, me };
};
