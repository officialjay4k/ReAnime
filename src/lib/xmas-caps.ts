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

function blob(width: number, height: number): string {
let seed = Math.round(width * 13 + height * 7);
const rand = () => {
seed = (seed * 1664525 + 1013904223) >>> 0;
return seed / 4294967296;
};
const steps = Math.max(3, Math.round(width / 14));
const top: string[] = [];
for (let i = 0; i <= steps; i++) {
const x = (width * i) / steps;
const y = 2 + rand() * (height * 0.42);
top.push(`${x.toFixed(1)} ${y.toFixed(1)}`);
}
const path = `M0 ${height} L${top.join(' L')} L${width} ${height} Z`;
const dots: string[] = [];
for (let i = 0; i < Math.max(2, Math.round(width / 26)); i++) {
const cx = 3 + rand() * (width - 6);
const cy = height * (0.2 + rand() * 0.5);
const r = 1 + rand() * 2.2;
dots.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}"/>`);
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><path d="${path}" fill="white" fill-opacity=".94"/><g fill="white" fill-opacity=".8">${dots.join('')}</g></svg>`;
return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

const caps = new WeakMap<HTMLElement, HTMLElement>();

function addCap(el: HTMLElement) {
if (caps.has(el)) return;
const style = getComputedStyle(el);
if (style.position === 'static') return;
const rect = el.getBoundingClientRect();
if (rect.width < 18) return;
const span = document.createElement('span');
span.className = 'xf-cap';
const height = 15 + Math.min(9, Math.round(rect.width / 40));
const top = -(height * 0.55);
span.style.top = `${top.toFixed(0)}px`;
span.style.height = `${height}px`;
span.style.left = '';
span.style.right = '-3px';
span.style.left = '3px';
span.style.backgroundImage = blob(Math.round(rect.width), height);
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
