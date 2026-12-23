/** The mascot stands in for every member who has not uploaded a picture yet. */
export const DEFAULT_AVATAR = '/rover.jpg';

/**
 * A member's picture, as a URL a list can render.
 *
 * An uploaded face is stored as a data URL, and a list of forty members carrying
 * forty base64 blobs is the reason the leaderboard rail arrived blank long before
 * the rest of the page: the payload was megabytes and the images only decoded at
 * the end. `/api/v1/avatar/<id>` serves the same bytes from one small request per
 * face, cacheable, so every rail points at the same stable URL.
 */
export const avatarUrl = (user?: { id?: string; pfp?: string | null } | null): string => {
const pfp = user?.pfp?.trim();
if (!pfp) return DEFAULT_AVATAR;
if (user?.id) return `/api/v1/avatar/${encodeURIComponent(user.id)}`;
return /^(https?:\/\/|data:image\/|\/)/i.test(pfp) ? pfp : DEFAULT_AVATAR;
};

export const avatarOf = (user?: { id?: string; pfp?: string | null } | null): string => avatarUrl(user);
