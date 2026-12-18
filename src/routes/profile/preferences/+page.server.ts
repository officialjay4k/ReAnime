import type { PageServerLoad } from './$types';

/**
 * Guests may open preferences: upstream lets a signed-out visitor change the
 * playback and display options, which are stored per device, while the account,
 * sync and security panes stay behind sign-in. Those panes are gated in
 * SettingsShell, so the page itself does not redirect.
 */
export const load: PageServerLoad = () => ({});
