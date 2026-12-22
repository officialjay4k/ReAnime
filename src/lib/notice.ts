/**
 * What a reader is allowed to see in the announcement strip.
 *
 * The admin form ships with its own labels as defaults — "Eyebrow", "Testing notice",
 * "Button" — so a half-filled form looked like a real banner on the front page. Anything
 * still holding that copy is treated as unwritten, and an unwritten notice is no notice.
 */
export type SiteNoticeLike = {
enabled?: boolean;
dismissible?: boolean;
eyebrow?: string;
text?: string;
href?: string;
ctaLabel?: string;
ctaHref?: string;
};

const PLACEHOLDER = /^(testing notice|eyebrow|button)$/i;

export function noticeForDisplay<T extends SiteNoticeLike>(notice: T): T {
const text = String(notice.text ?? '').trim();
const eyebrow = String(notice.eyebrow ?? '').trim();
if (!notice.enabled || !text || PLACEHOLDER.test(text) || PLACEHOLDER.test(eyebrow)) {
return { ...notice, enabled: false, text: '', eyebrow: '' };
}
return { ...notice, enabled: true, text, eyebrow };
}
