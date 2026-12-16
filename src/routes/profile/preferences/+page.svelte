<script lang="ts">
import { tick } from 'svelte';
import { page } from '$app/state';
import SettingsShell from '$lib/components/SettingsShell.svelte';
import SettingsSections, { type SectionId } from '$lib/components/SettingsSections.svelte';

const data = $derived(page.data as any);
const user = $derived(data.user?.user);

let active = $state<SectionId>('preferences');

// Deep links from the rail (`/profile/preferences#security`) light up the tab
// and scroll to the section, including on first paint.
$effect(() => {
const id = page.url.hash.replace('#', '') as SectionId;
if (!id) return;
active = id;
// The sections mount on the client, so the browser's own hash scroll has
// already happened by the time they exist.
void tick().then(() => document.getElementById(`section-${id}`)?.scrollIntoView({ block: 'start' }));
});
</script>

<svelte:head>
<title>Preferences - Re:ANIME</title>
</svelte:head>

<SettingsShell {active} mode="sections" user={{ ...user, id: user?.id, email: user?.email }}>
<SettingsSections {active} onchange={(id) => (active = id)} />
</SettingsShell>
