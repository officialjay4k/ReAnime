/**
 * The Christmas look sits a cap of snow on primary buttons. The original does
 * this by appending a generated blob to every matching control after the theme
 * transition, then re-scanning when the DOM changes.
 */
const TARGETS = [
'a.bg-primary',
'button.bg-primary',
'.header-cta',
'button.-skew-x-12',
'a.-skew-x-12',
'button.group.relative'
].join(',');

const caps = new WeakMap<HTMLElement, HTMLElement>();

function addCap(el: HTMLElement) {
if (caps.has(el)) return;
const style = getComputedStyle(el);
// The theme makes the same call for these controls when it draws the cap itself:
// a cap is positioned, so the control has to be a containing block.
if (style.position === 'static') el.style.position = 'relative';
const rect = el.getBoundingClientRect();
if (rect.width < 18) return;
const span = document.createElement('span');
span.className = 'xf-cap';
const height = 15 + Math.min(9, Math.round(rect.width / 40));
const top = -(height * 0.55);
span.style.top = `${top.toFixed(0)}px`;
span.style.height = `${height}px`;
	span.style.right = '-3px';
	span.style.left = '3px';
span.style.left = '3px';
	// The theme's own cap art: the wide drift for a button, the short one for a chip.
	span.style.backgroundImage = rect.width < 96 ? 'var(--xf-snow-sm)' : 'var(--xf-snow)';
el.appendChild(span);
caps.set(el, span);
}

export function applySnowCaps() {
if (typeof document === 'undefined') return;
document.querySelectorAll<HTMLElement>(TARGETS).forEach(addCap);
}

export function removeSnowCaps() {
if (typeof document === 'undefined') return;
document.querySelectorAll<HTMLElement>('.xf-cap').forEach((el) => el.remove());
}

export function watchSnowCaps(): () => void {
if (typeof document === 'undefined') return () => {};
let queued = 0;
const run = () => {
cancelAnimationFrame(queued);
queued = requestAnimationFrame(() => applySnowCaps());
};
const mo = new MutationObserver(run);
mo.observe(document.body, { childList: true, subtree: true });
addEventListener('resize', run);
run();
return () => {
mo.disconnect();
removeEventListener('resize', run);
cancelAnimationFrame(queued);
};
}
