<script lang="ts">
        import './create-room-dialog.css';
        import { toasts } from '$lib/stores/app.svelte';

        let {
                open = false,
                animeTitle = '',
                cover = '',
                episode = 1,
                episodeTitle = '',
                onclose = () => {},
                oncreate = async (_: { title: string; visibility: string; start: string; voice: string }) => {}
        }: {
                open?: boolean;
                animeTitle?: string;
                cover?: string;
                episode?: number;
                episodeTitle?: string;
                onclose?: () => void;
                oncreate?: (payload: {
                        title: string;
                        visibility: string;
                        start: string;
                        voice: string;
                }) => Promise<void>;
        } = $props();

        let title = $state('Watch Together Room');
        let visibility = $state('public');
        let start = $state('now');
        let voice = $state('off');
        let busy = $state(false);

        $effect(() => {
                if (!open) return;
                title = 'Watch Together Room';
                visibility = 'public';
                start = 'now';
                voice = 'off';
                const onkey = (e: KeyboardEvent) => {
                        if (e.key === 'Escape') onclose();
                };
                window.addEventListener('keydown', onkey);
                return () => window.removeEventListener('keydown', onkey);
        });

        async function create() {
                if (busy) return;
                busy = true;
                try {
                        await oncreate({ title: title.trim(), visibility, start, voice });
                } catch {
                        toasts.push('Watch Together', 'Could not create the room.', 'error');
                } finally {
                        busy = false;
                }
        }
</script>

{#if open}
        <div class="create-room-backdrop" role="dialog" aria-labelledby="create-room-title" aria-modal="true">
                <div class="create-room-dialog">
                        <div class="crd-hatch" aria-hidden="true"></div>
                        <div class="crd-arc" aria-hidden="true"></div>
                        <button class="create-room-close-btn" aria-label="Close dialog" onclick={onclose}>
                                <svg
                                        xmlns="http://www.w3.org/2000/svg"
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        stroke-width="2"
                                        stroke-linecap="round"
                                        stroke-linejoin="round"
                                        class="create-room-close-icon"
                                        aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg
                                >
                        </button>
                        <div class="create-room-scroll">
                                <div class="create-room-header">
                                        <span class="create-room-kicker">Watch Together</span>
                                        <h1 id="create-room-title" class="create-room-title">Create a Room</h1>
                                        <p class="create-room-subtitle">
                                                Set up a synced room and watch with friends.
                                        </p>
                                </div>
                                <div class="anime-preview">
                                        <div class="anime-image-container">
                                                <div
                                                        class="anime-background-blur"
                                                        style="background-image: url('{cover}');"
                                                ></div>
                                                <div class="anime-scrim" aria-hidden="true"></div>
                                                <div class="anime-ruler" aria-hidden="true"></div>
                                                <div class="anime-image-wrapper">
                                                        <img class="anime-cover" src={cover} alt={animeTitle} />
                                                </div>
                                                <div class="anime-title-inside">
                                                        <h3 class="anime-title-inside-text">{animeTitle}</h3>
                                                        <p class="episode-title-inside">{episodeTitle || animeTitle}</p>
                                                </div>
                                                <div class="episode-badge-overlay">
                                                        <span class="episode-badge">
                                                                <svg
                                                                        xmlns="http://www.w3.org/2000/svg"
                                                                        viewBox="0 0 24 24"
                                                                        fill="none"
                                                                        stroke="currentColor"
                                                                        stroke-width="2"
                                                                        class="episode-icon"
                                                                        aria-hidden="true"
                                                                        ><path d="m10 8 6 4-6 4V8Z" /><rect
                                                                                width="18"
                                                                                height="18"
                                                                                x="3"
                                                                                y="3"
                                                                                rx="2"
                                                                        /></svg
                                                                >
                                                                EP {episode}</span
                                                        >
                                                </div>
                                        </div>
                                </div>
                                <div class="create-room-form-container">
                                        <form
                                                class="create-room-form"
                                                onsubmit={(e) => {
                                                        e.preventDefault();
                                                        void create();
                                                }}
                                        >
                                                <div class="form-field">
                                                        <label for="room-title" class="form-label">Room Title</label>
                                                        <input
                                                                id="room-title"
                                                                type="text"
                                                                class="form-input"
                                                                placeholder="Enter room title"
                                                                maxlength="100"
                                                                bind:value={title}
                                                        />
                                                </div>
                                                <div class="form-field">
                                                        <label class="form-label">Room Type</label>
                                                        <div class="radio-group is-visibility">
                                                                {#each [
                                                                        { v: 'public', label: 'Public' },
                                                                        { v: 'unlisted', label: 'Link only' },
                                                                        { v: 'friends', label: 'Friends only' }
                                                                ] as opt (opt.v)}
                                                                        <label
                                                                                class="radio-option"
                                                                                class:selected={visibility === opt.v}
                                                                        >
                                                                                <input
                                                                                        type="radio"
                                                                                        class="radio-input"
                                                                                        value={opt.v}
                                                                                        bind:group={visibility}
                                                                                />
                                                                                <div class="radio-indicator"></div>
                                                                                <div class="radio-content">
                                                                                        <span class="radio-label">{opt.label}</span>
                                                                                </div>
                                                                        </label>
                                                                {/each}
                                                        </div>
                                                        <button
                                                                type="button"
                                                                class="invite-toggle"
                                                                aria-expanded="false"
                                                        >
                                                                <svg
                                                                        xmlns="http://www.w3.org/2000/svg"
                                                                        viewBox="0 0 24 24"
                                                                        fill="none"
                                                                        stroke="currentColor"
                                                                        stroke-width="2"
                                                                        width="15"
                                                                        height="15"
                                                                        aria-hidden="true"
                                                                        ><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle
                                                                                cx="9"
                                                                                cy="7"
                                                                                r="4"
                                                                        /><path d="M19 8v6M22 11h-6" /></svg
                                                                >
                                                                <span class="invite-toggle-label">Invite friends</span>
                                                                <svg
                                                                        xmlns="http://www.w3.org/2000/svg"
                                                                        viewBox="0 0 24 24"
                                                                        fill="none"
                                                                        stroke="currentColor"
                                                                        stroke-width="2"
                                                                        width="15"
                                                                        height="15"
                                                                        class="invite-chevron"
                                                                        aria-hidden="true"
                                                                        ><path d="m6 9 6 6 6-6" /></svg
                                                                >
                                                        </button>
                                                        <div class="invite-panel" inert>
                                                                <div class="invite-panel-inner">
                                                                        <div class="invite-panel-body"></div>
                                                                </div>
                                                        </div>
                                                </div>
                                                <div class="form-field">
                                                        <label class="form-label">Start Time</label>
                                                        <div class="radio-group">
                                                                {#each [
                                                                        { v: 'now', label: 'Start Now', desc: 'Start instantly' },
                                                                        { v: 'scheduled', label: 'Schedule Later', desc: 'Set a time' }
                                                                ] as opt (opt.v)}
                                                                        <label class="radio-option" class:selected={start === opt.v}>
                                                                                <input
                                                                                        type="radio"
                                                                                        class="radio-input"
                                                                                        value={opt.v}
                                                                                        bind:group={start}
                                                                                />
                                                                                <div class="radio-indicator"></div>
                                                                                <div class="radio-content">
                                                                                        <span class="radio-label">{opt.label}</span>
                                                                                        <span class="radio-description">{opt.desc}</span>
                                                                                </div>
                                                                        </label>
                                                                {/each}
                                                        </div>
                                                </div>
                                                <div class="form-field">
                                                        <label class="form-label">Voice Chat</label>
                                                        <div class="radio-group">
                                                                {#each [
                                                                        { v: 'off', label: 'Off', desc: 'Text chat only' },
                                                                        { v: 'byo', label: 'Enabled', desc: 'Use your own keys' }
                                                                ] as opt (opt.v)}
                                                                        <label class="radio-option" class:selected={voice === opt.v}>
                                                                                <input
                                                                                        type="radio"
                                                                                        class="radio-input"
                                                                                        value={opt.v}
                                                                                        bind:group={voice}
                                                                                />
                                                                                <div class="radio-indicator"></div>
                                                                                <div class="radio-content">
                                                                                        <span class="radio-label">{opt.label}</span>
                                                                                        <span class="radio-description">{opt.desc}</span>
                                                                                </div>
                                                                        </label>
                                                                {/each}
                                                        </div>
                                                </div>
                                                <div class="room-features">
                                                        <h4 class="features-title">Room Features</h4>
                                                        <div class="features-list">
                                                                {#each ['Synchronized playback', 'Real-time chat', 'Multiple viewers', 'Host controls'] as feature (feature)}
                                                                        <div class="feature-item">
                                                                                <svg
                                                                                        xmlns="http://www.w3.org/2000/svg"
                                                                                        viewBox="0 0 24 24"
                                                                                        fill="none"
                                                                                        stroke="currentColor"
                                                                                        stroke-width="2.5"
                                                                                        class="feature-icon"
                                                                                        aria-hidden="true"
                                                                                        ><path d="M20 6 9 17l-5-5" /></svg
                                                                                >
                                                                                <span>{feature}</span>
                                                                        </div>
                                                                {/each}
                                                        </div>
                                                </div>
                                                <button type="submit" class="create-room-btn" disabled={busy}>
                                                        Create Room
                                                </button>
                                        </form>
                                </div>
                        </div>
                </div>
        </div>
{/if}
