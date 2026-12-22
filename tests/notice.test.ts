import { describe, expect, it } from 'vitest';
import { noticeForDisplay } from '../src/lib/notice';

const form = (over: Record<string, unknown> = {}) => ({
enabled: true,
dismissible: true,
eyebrow: 'Eyebrow',
text: 'Testing notice',
href: '/home',
ctaLabel: 'Button',
ctaHref: '/search',
...over
});

describe('noticeForDisplay', () => {
it('drops the admin form placeholders so a half-filled form never shows', () => {
expect(noticeForDisplay(form()).enabled).toBe(false);
expect(noticeForDisplay(form()).text).toBe('');
});

it('drops a notice left on with no copy', () => {
expect(noticeForDisplay(form({ text: '', eyebrow: '' })).enabled).toBe(false);
});

it('keeps a notice somebody actually wrote', () => {
const notice = noticeForDisplay(form({ eyebrow: 'Maintenance', text: 'Streams move tonight at 22:00', ctaLabel: 'Read more' }));
expect(notice.enabled).toBe(true);
expect(notice.text).toBe('Streams move tonight at 22:00');
expect(notice.eyebrow).toBe('Maintenance');
});
});
