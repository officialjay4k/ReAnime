<script lang="ts">
        import { browser } from '$app/environment';

        // The strip is off unless an admin writes a notice: text, link and CTA all
        // come from this deployment's own settings, never from shipped copy.
        export type SiteNotice = {
                enabled: boolean;
                dismissible: boolean;
                eyebrow: string;
                text: string;
                href: string;
                ctaLabel: string;
                ctaHref: string;
        };

        let { notice = null }: { notice?: SiteNotice | null } = $props();

        const KEY = 'project_r_notice_dismissed';
        let dismissed = $state(false);

        $effect(() => {
                if (!browser) return;
                // A rewritten notice shows again so the change is actually seen.
                dismissed = localStorage.getItem(KEY) === notice?.text;
        });

        function dismiss() {
                dismissed = true;
                if (browser) localStorage.setItem(KEY, notice?.text ?? '');
        }
</script>

{#if notice?.enabled && notice.text && (!notice.dismissible || !dismissed)}
        <div class="notice c-1744olk">
                <span class="notice-hatch c-1744olk" aria-hidden="true"></span>
                <span class="notice-arc c-1744olk" aria-hidden="true"></span>
                {#snippet body()}
                        <span class="notice-icon c-1744olk">
                                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="h-4 w-4"><path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"></path></svg>
                        </span>
                        {#if notice.eyebrow}
                                <span class="notice-eyebrow c-1744olk">
                                        <span class="notice-eyebrow-text c-1744olk">{notice.eyebrow}</span>
                                        <span class="notice-ruler c-1744olk" aria-hidden="true"></span>
                                </span>
                        {/if}
                        <span class="notice-text c-1744olk">{notice.text}</span>
                {/snippet}

                {#if notice.href}
                        <a
                                href={notice.href}
                                target={notice.href.startsWith('http') ? '_blank' : undefined}
                                rel="noopener noreferrer"
                                class="notice-link c-1744olk"
                        >
                                {@render body()}
                        </a>
                {:else}
                        <span class="notice-link c-1744olk">{@render body()}</span>
                {/if}

                {#if notice.ctaLabel && notice.ctaHref}
                        <a
                                class="notice-cta c-1744olk"
                                href={notice.ctaHref}
                                target={notice.ctaHref.startsWith('http') ? '_blank' : undefined}
                                rel="noopener noreferrer"
                        >
                                <span class="notice-cta-text">{notice.ctaLabel}</span>
                                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="h-3.5 w-3.5"><path d="m9 18 6-6-6-6"></path></svg>
                        </a>
                {/if}

                {#if notice.dismissible}
                        <button class="notice-dismiss c-1744olk" aria-label="Dismiss announcement" onclick={dismiss}>
                                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="h-3.5 w-3.5"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>
                        </button>
                {/if}
        </div>
{/if}
