export interface ChatId {
id: string | number;
}

/** Ids that arrived since the previous poll, ignoring a first batch. */
export function arrivedIds(prev: (string | number)[], next: ChatId[]): string[] {
if (prev.length === 0) return [];
const seen = new Set(prev.map(String));
return next.map((m) => String(m.id)).filter((id) => !seen.has(id));
}
