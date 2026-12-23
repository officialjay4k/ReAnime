/**
 * The two motion guards the reference's nameplates rely on, copied in behaviour
 * from its `6wHlHb2A.js` chunk.
 *
 * `observeVisibility` turns an element's animation on only while it is near the
 * viewport, so a list of fifty glowing names does not burn frames offscreen and
 * nothing animates during hydration.
 *
 * `quantizeStartTimes` snaps every running animation of an element onto a shared
 * time grid. Without it, a re-render that recreates the animated spans restarts
 * them at a different phase and the name visibly jumps — the flicker.
 */

type VisibilityCallback = (visible: boolean) => void;

const callbacks = new WeakMap<Element, VisibilityCallback>();
let observer: IntersectionObserver | null = null;

export const observeVisibility = (node: Element, cb: VisibilityCallback) => {
	let current = cb;

	const start = () => {
		if (typeof IntersectionObserver === 'undefined') {
			cb(true);
			return;
		}
		observer ??= new IntersectionObserver(
			(entries) => {
				for (const entry of entries) callbacks.get(entry.target)?.(entry.isIntersecting);
			},
			{ rootMargin: '120px' }
		);
		callbacks.set(node, (visible) => current(visible));
		observer.observe(node);
	};

	start();

	return {
		update(next: VisibilityCallback) {
			current = next;
			start();
		},
		destroy() {
			observer?.unobserve(node);
			callbacks.delete(node);
		}
	};
};

const queued = new Map<Element, { grid: number; lock: boolean }>();
let frame = 0;

export const quantizeStartTimes = (node: Element, grid = 25, lock = false) => {
	if (typeof (node as HTMLElement).getAnimations !== 'function') return;
	queued.set(node, { grid, lock });
	if (frame) return;
	frame = requestAnimationFrame(() => {
		frame = 0;
		const now = Number(document.timeline?.currentTime);
		for (const [el, { grid: step, lock: frozen }] of queued) {
			if (!el.isConnected) continue;
			for (const animation of el.getAnimations({ subtree: true })) {
				const start = typeof animation.startTime === 'number' ? animation.startTime : now;
				if (Number.isFinite(start)) {
					animation.startTime = frozen ? 0 : Math.round(start / step) * step;
				}
			}
		}
		queued.clear();
	});
};
