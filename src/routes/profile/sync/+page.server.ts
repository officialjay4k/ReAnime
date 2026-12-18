import type { PageServerLoad } from './$types';

/**
 * Guests may open the settings shell: playback and display options are per
 * device, so they work signed out. The account, notification, privacy, sync and
 * security panes are hidden by SettingsShell for guests instead of redirecting.
 */
export const load: PageServerLoad = () => ({});
