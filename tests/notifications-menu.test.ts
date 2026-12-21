import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import NotificationsMenu from '$lib/components/NotificationsMenu.svelte';

describe('header notifications dropdown', () => {
it('renders nothing while closed', () => {
const { body } = render(NotificationsMenu, { props: { open: false } });
expect(body).not.toContain('nm-panel');
});

it('renders the three folders, the mark-all control and the empty state', () => {
const { body } = render(NotificationsMenu, { props: { open: true } });
expect(body).toContain('nm-panel');
expect(body).toContain('role="dialog"');
for (const label of ['Community', 'Anime', 'System']) expect(body).toContain(label);
expect(body).toContain('Mark all as read');
expect(body).toContain('No community notifications yet.');
});

it('marks Community as the selected folder', () => {
const { body } = render(NotificationsMenu, { props: { open: true } });
expect(body).toMatch(/aria-selected="true"[^>]*>[\s\S]*?Community/);
});
});
