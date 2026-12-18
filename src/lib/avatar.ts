/** The mascot stands in for every member who has not uploaded a picture yet. */
export const DEFAULT_AVATAR = '/rover.jpg';

export const avatarOf = (user?: { pfp?: string | null } | null): string =>
	user?.pfp?.trim() ? user.pfp : DEFAULT_AVATAR;
