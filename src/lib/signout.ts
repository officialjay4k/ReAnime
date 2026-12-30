import { invalidateAll } from '$app/navigation';
import { session } from '$lib/stores/session.svelte';

/**
 * One sign-out for every button on the site.
 *
 * The header called the logout endpoint and jumped home; the settings page posted
 * a bare form to `/logout`, which is a route, so the user landed on a page instead
 * of the front door mid-session. Both now run this: show the overlay the owner
 * asked for ("signing out.." beside a spinning snowflake in the Christmas theme,
 * a ring otherwise), end the session, land on `/`.
 */
const OVERLAY_ID = 'signout-overlay';

function overlay(): HTMLElement {
	let node = document.getElementById(OVERLAY_ID);
	if (node) return node;
	node = document.createElement('div');
	node.id = OVERLAY_ID;
	node.setAttribute('role', 'status');
	node.setAttribute('aria-live', 'polite');
	node.style.cssText =
		'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;' +
		'justify-content:center;gap:0.75rem;background:rgba(0,0,0,0.72);color:#fafafa;' +
		'font-size:0.875rem;font-weight:600;letter-spacing:0.02em;backdrop-filter:blur(2px)';
	const xmas =
		document.documentElement.dataset.xmas === '1' || document.cookie.includes('xmasTheme=1');
	const spinner = document.createElement('span');
	spinner.setAttribute('aria-hidden', 'true');
	spinner.textContent = xmas ? '❄' : '';
	spinner.style.cssText =
		'display:inline-block;font-size:1.5rem;line-height:1;animation:signout-spin 1.1s linear infinite';
	if (!xmas) {
		spinner.style.cssText =
			'display:inline-block;width:1.5rem;height:1.5rem;border:2px solid rgba(255,255,255,0.25);' +
			'border-top-color:#fafafa;border-radius:9999px;animation:signout-spin 0.8s linear infinite';
	}
	const style = document.createElement('style');
	style.textContent = '@keyframes signout-spin{to{transform:rotate(360deg)}}';
	const label = document.createElement('span');
	label.textContent = 'signing out..';
	node.append(style, spinner, label);
	document.body.appendChild(node);
	return node;
}

export async function signOut(): Promise<void> {
	if (typeof document === 'undefined') return;
	const node = overlay();
	await fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => null);
	// Drop the client's copy before anything re-renders: the header reads this store,
	// and the loader's null only lands on the next navigation.
	session.clear();
	await invalidateAll();
	window.location.assign('/');
}
