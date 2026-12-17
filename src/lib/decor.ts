/**
 * Upstream sends avatar decorations as bare ids ("snowfall") and lets the client
 * resolve them against the asset CDN; full URLs pass through untouched.
 */
export const decorUrl = (id?: string | null): string => {
if (!id) return '';
if (/^https?:\/\//.test(id)) return id;
return `https://static.anicdn.cc/avatar-decorations/sm/${id}.avif`;
};
