// The app links the vendored Tailwind sheet from app.html and imports app.css in
// its layout; the harness has no layout, so it pulls both in directly.
import '$lib/vendor/0.B7sN7J7q.css';
import '../../src/app.css';
import { mount } from 'svelte';
import StatsCard from '$lib/components/StatsCard.svelte';
import SettingsShell from '$lib/components/SettingsShell.svelte';

// Fixture props only: both components mount from hand-written data, so the frozen
// database is never touched. `?view=settings` renders the guest settings pane.
const view = new URLSearchParams(location.search).get('view') ?? 'stats';
const target = document.getElementById('app')!;

if (view === 'settings') {
        mount(SettingsShell, { target, props: { initial: 'account' } });
} else {
        mount(StatsCard, {
                target,
                props: {
                        open: true,
                        username: 'J5rdyn',
                        level: 23,
                        memberSince: '2026.07.28',
                        metrics: { grind: 34, yapper: 12, support: 0, binge: 21, streak: 7 }
                }
        });
}
