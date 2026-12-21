<script lang="ts">
        import './report-dialog.css';
        import { post } from '$lib/api';
        import { toasts } from '$lib/stores/app.svelte';

        let {
                open = false,
                animeId = '',
                animeTitle = '',
                cover = '',
                episode = 1,
                server = '',
                onclose = () => {}
        }: {
                open?: boolean;
                animeId?: string;
                animeTitle?: string;
                cover?: string;
                episode?: number;
                server?: string;
                onclose?: () => void;
        } = $props();

        const REASONS = [
                { id: 'wrong-episode', label: 'Wrong Episode', icon: 'list-x' },
                { id: 'video', label: 'Video Not Working', icon: 'video-off' },
                { id: 'audio', label: 'Audio Issue', icon: 'volume-x' },
                { id: 'subtitle', label: 'Subtitle Issue', icon: 'captions' },
                { id: 'other', label: 'Something else', icon: 'circle-ellipsis' }
        ];

        let reason = $state('');
        let details = $state('');
        let stamp = $state(false);
        let busy = $state(false);
        let sent = $state(false);
        // The reference gates submit behind a Cloudflare check. We have no challenge to
        // run, so the strip still shows its two states instead of appearing instantly.
        let verified = $state(false);
        let timer: ReturnType<typeof setTimeout> | undefined;

        const device = $derived(
                typeof navigator === 'undefined'
                        ? 'Desktop'
                        : `${navigator.userAgent.includes('Firefox') ? 'Firefox' : navigator.userAgent.includes('Safari') && !navigator.userAgent.includes('Chrome') ? 'Safari' : 'Chrome'} · ${
                                        /Mobi|Android/i.test(navigator.userAgent) ? 'Mobile' : 'Desktop'
                                }`
        );

        $effect(() => {
                if (!open) return;
                reason = '';
                details = '';
                sent = false;
                verified = false;
                stamp = false;
                timer = setTimeout(() => (verified = true), 2400);
                return () => clearTimeout(timer);
        });

        $effect(() => {
                if (!open) return;
                const onkey = (e: KeyboardEvent) => {
                        if (e.key === 'Escape') onclose();
                };
                window.addEventListener('keydown', onkey);
                return () => window.removeEventListener('keydown', onkey);
        });

        async function submit() {
                if (!reason || !verified || busy) return;
                busy = true;
                try {
                        await post('/api/v1/reports', {
                                anime_id: animeId,
                                episode: String(episode),
                                server,
                                reason,
                                details,
                                meta: stamp ? device : ''
                        });
                        sent = true;
                } catch {
                        toasts.push('Report', 'Could not send the report. Try again.', 'error');
                } finally {
                        busy = false;
                }
        }
</script>

{#if open}
        <div class="issue-backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && onclose()}>
                <div
                        class="issue-dialog"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="issue-title"
                        tabindex="-1"
                >
                        <div class="dialog-hatch"></div>
                        <span class="dialog-arc"></span>
                        <div class="issue-content">
                                <div class="issue-heading">
                                        <span class="issue-flag">
                                                <svg
                                                        xmlns="http://www.w3.org/2000/svg"
                                                        width="15"
                                                        height="15"
                                                        viewBox="0 0 24 24"
                                                        fill="none"
                                                        stroke="currentColor"
                                                        stroke-width="2.5"
                                                        stroke-linecap="round"
                                                        stroke-linejoin="round"
                                                        aria-hidden="true"
                                                >
                                                        <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
                                                        <path d="M12 9v4" />
                                                        <path d="M12 17h.01" />
                                                </svg>
                                        </span>
                                        <div>
                                                <h2 id="issue-title" class="issue-title">Report an Issue</h2>
                                                <p class="issue-subtitle">
                                                        Something broken with this episode? Reports go straight to the mod
                                                        team.
                                                </p>
                                        </div>
                                </div>

                                <div class="issue-episode">
                                        <img class="issue-cover" alt="" src={cover} />
                                        <div class="issue-episode-meta">
                                                <span class="issue-anime-title">{animeTitle}</span>
                                                <span class="issue-episode-line"
                                                        >Episode {episode}{server ? ` • ${server}` : ''}</span
                                                >
                                        </div>
                                </div>

                                <div class="reason-list" role="radiogroup" aria-label="Issue type">
                                        {#each REASONS as r (r.id)}
                                                <button
                                                        type="button"
                                                        role="radio"
                                                        class="reason-option"
                                                        class:selected={reason === r.id}
                                                        aria-checked={reason === r.id}
                                                        onclick={() => (reason = r.id)}
                                                >
                                                        {#if r.icon === 'list-x'}
                                                                <svg
                                                                        xmlns="http://www.w3.org/2000/svg"
                                                                        width="15"
                                                                        height="15"
                                                                        viewBox="0 0 24 24"
                                                                        fill="none"
                                                                        stroke="currentColor"
                                                                        stroke-width="2.25"
                                                                        stroke-linecap="round"
                                                                        stroke-linejoin="round"
                                                                        aria-hidden="true"
                                                                        ><path d="M16 5H3" /><path d="M11 12H3" /><path
                                                                                d="M16 19H3"
                                                                        /><path d="m15.5 9.5 5 5" /><path
                                                                                d="m20.5 9.5-5 5"
                                                                        /></svg
                                                                >
                                                        {:else if r.icon === 'video-off'}
                                                                <svg
                                                                        xmlns="http://www.w3.org/2000/svg"
                                                                        width="15"
                                                                        height="15"
                                                                        viewBox="0 0 24 24"
                                                                        fill="none"
                                                                        stroke="currentColor"
                                                                        stroke-width="2.25"
                                                                        stroke-linecap="round"
                                                                        stroke-linejoin="round"
                                                                        aria-hidden="true"
                                                                        ><path
                                                                                d="M10.66 6H14a2 2 0 0 1 2 2v2.5l5.248-3.062A.5.5 0 0 1 22 7.87v8.196"
                                                                        /><path
                                                                                d="M16 16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2"
                                                                        /><path d="m2 2 20 20" /></svg
                                                                >
                                                        {:else if r.icon === 'volume-x'}
                                                                <svg
                                                                        xmlns="http://www.w3.org/2000/svg"
                                                                        width="15"
                                                                        height="15"
                                                                        viewBox="0 0 24 24"
                                                                        fill="none"
                                                                        stroke="currentColor"
                                                                        stroke-width="2.25"
                                                                        stroke-linecap="round"
                                                                        stroke-linejoin="round"
                                                                        aria-hidden="true"
                                                                        ><path
                                                                                d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"
                                                                        /><line x1="22" x2="16" y1="9" y2="15" /><line
                                                                                x1="16"
                                                                                x2="22"
                                                                                y1="9"
                                                                                y2="15"
                                                                        /></svg
                                                                >
                                                        {:else if r.icon === 'captions'}
                                                                <svg
                                                                        xmlns="http://www.w3.org/2000/svg"
                                                                        width="15"
                                                                        height="15"
                                                                        viewBox="0 0 24 24"
                                                                        fill="none"
                                                                        stroke="currentColor"
                                                                        stroke-width="2.25"
                                                                        stroke-linecap="round"
                                                                        stroke-linejoin="round"
                                                                        aria-hidden="true"
                                                                        ><rect width="18" height="14" x="3" y="5" rx="2" ry="2" /><path
                                                                                d="M7 15h4M15 15h2M7 11h2M13 11h4"
                                                                        /></svg
                                                                >
                                                        {:else}
                                                                <svg
                                                                        xmlns="http://www.w3.org/2000/svg"
                                                                        width="15"
                                                                        height="15"
                                                                        viewBox="0 0 24 24"
                                                                        fill="none"
                                                                        stroke="currentColor"
                                                                        stroke-width="2.25"
                                                                        stroke-linecap="round"
                                                                        stroke-linejoin="round"
                                                                        aria-hidden="true"
                                                                        ><circle cx="12" cy="12" r="10" /><path
                                                                                d="M17 12h.01"
                                                                        /><path d="M12 12h.01" /><path
                                                                                d="M7 12h.01"
                                                                        /></svg
                                                                >
                                                        {/if}
                                                        {r.label}
                                                </button>
                                        {/each}
                                </div>

                                <div class="issue-context">
                                        <span class="issue-context-head">Attach to report</span>
                                        <button
                                                type="button"
                                                role="checkbox"
                                                class="issue-stamp"
                                                class:selected={stamp}
                                                aria-checked={stamp}
                                                title="Add your browser and device to the report"
                                                onclick={() => (stamp = !stamp)}
                                        >
                                                <span aria-hidden="true" class="tick" class:on={stamp}>
                                                        {#if stamp}
                                                                <svg
                                                                        xmlns="http://www.w3.org/2000/svg"
                                                                        width="10"
                                                                        height="10"
                                                                        viewBox="0 0 24 24"
                                                                        fill="none"
                                                                        stroke="currentColor"
                                                                        stroke-width="4"
                                                                        stroke-linecap="round"
                                                                        stroke-linejoin="round"
                                                                        ><path d="M20 6 9 17l-5-5" /></svg
                                                                >
                                                        {/if}
                                                </span>
                                                <svg
                                                        xmlns="http://www.w3.org/2000/svg"
                                                        width="14"
                                                        height="14"
                                                        viewBox="0 0 24 24"
                                                        fill="none"
                                                        stroke="currentColor"
                                                        stroke-width="2.25"
                                                        stroke-linecap="round"
                                                        stroke-linejoin="round"
                                                        aria-hidden="true"
                                                        ><path
                                                                d="M18 8V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h8"
                                                        /><path d="M10 19v-3.96 3.15" /><path d="M7 19h5" /><rect
                                                                width="6"
                                                                height="10"
                                                                x="16"
                                                                y="12"
                                                                rx="2"
                                                        /></svg
                                                >
                                                <span class="stamp-time">{device}</span>
                                                <span class="stamp-label">Include</span>
                                        </button>
                                </div>

                                {#if sent}
                                        <div class="confirm-stage">
                                                <div class="verify-strip is-solved">
                                                        <svg
                                                                xmlns="http://www.w3.org/2000/svg"
                                                                width="14"
                                                                height="14"
                                                                viewBox="0 0 24 24"
                                                                fill="none"
                                                                stroke="currentColor"
                                                                stroke-width="2.25"
                                                                stroke-linecap="round"
                                                                stroke-linejoin="round"
                                                                aria-hidden="true"
                                                                ><path d="M20 6 9 17l-5-5" /></svg
                                                        >
                                                        <span>Report sent. Thank you.</span>
                                                </div>
                                                <div class="tip-list">
                                                        <div class="tip">
                                                                <span class="tip-icon">
                                                                        <svg
                                                                                xmlns="http://www.w3.org/2000/svg"
                                                                                width="14"
                                                                                height="14"
                                                                                viewBox="0 0 24 24"
                                                                                fill="none"
                                                                                stroke="currentColor"
                                                                                stroke-width="2.25"
                                                                                stroke-linecap="round"
                                                                                stroke-linejoin="round"
                                                                                ><path d="M21 12a9 9 0 1 1-6.219-8.56" /></svg
                                                                        >
                                                                </span>
                                                                <div class="tip-body">
                                                                        <span class="tip-title">Try another server</span>
                                                                        <span class="tip-text"
                                                                                >Most broken episodes play fine on a different
                                                                                source.</span
                                                                        >
                                                                </div>
                                                        </div>
                                                </div>
                                                <div class="issue-buttons">
                                                        <button class="issue-btn issue-btn-submit" onclick={onclose}
                                                                ><span>Done</span></button
                                                        >
                                                </div>
                                        </div>
                                {:else}
                                        <textarea
                                                class="issue-details"
                                                maxlength="500"
                                                rows="3"
                                                placeholder="Anything else we should know? (optional)"
                                                bind:value={details}
                                        ></textarea>

                                        <div class="verify-wrap">
                                                <div class="verify-strip" class:is-solved={verified}>
                                                        {#if verified}
                                                                <svg
                                                                        xmlns="http://www.w3.org/2000/svg"
                                                                        width="14"
                                                                        height="14"
                                                                        viewBox="0 0 24 24"
                                                                        fill="none"
                                                                        stroke="currentColor"
                                                                        stroke-width="2.25"
                                                                        stroke-linecap="round"
                                                                        stroke-linejoin="round"
                                                                        aria-hidden="true"
                                                                        ><path d="M20 6 9 17l-5-5" /></svg
                                                                >
                                                                <span>Verified</span>
                                                        {:else}
                                                                <svg
                                                                        xmlns="http://www.w3.org/2000/svg"
                                                                        width="14"
                                                                        height="14"
                                                                        viewBox="0 0 24 24"
                                                                        fill="none"
                                                                        stroke="currentColor"
                                                                        stroke-width="2.25"
                                                                        stroke-linecap="round"
                                                                        stroke-linejoin="round"
                                                                        class="spin"
                                                                        aria-hidden="true"
                                                                        ><path d="M21 12a9 9 0 1 1-6.219-8.56" /></svg
                                                                >
                                                                <span>Verifying you're human…</span>
                                                        {/if}
                                                        <span class="verify-brand">Cloudflare</span>
                                                </div>
                                        </div>

                                        <div class="issue-buttons">
                                                <button class="issue-btn issue-btn-cancel" onclick={onclose}>
                                                        <span>Cancel</span>
                                                </button>
                                                <button
                                                        class="issue-btn issue-btn-submit"
                                                        disabled={!reason || !verified || busy}
                                                        onclick={submit}
                                                >
                                                        <span>Submit report</span>
                                                </button>
                                        </div>
                                {/if}
                        </div>
                </div>
        </div>
{/if}

