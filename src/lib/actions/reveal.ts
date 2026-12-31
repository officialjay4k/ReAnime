// Adds .reveal-init on mount and .reveal-in the first time the node scrolls
// into view, so sections rise gently instead of all animating at page load
// (mostly below the fold, unseen). Without IntersectionObserver the node is
// left untouched and simply renders visible.
export function reveal(node: HTMLElement) {
	if (typeof IntersectionObserver === 'undefined') return {};
	node.classList.add('reveal-init');
	const io = new IntersectionObserver(
		(entries) => {
			for (const entry of entries) {
				if (entry.isIntersecting) {
					node.classList.add('reveal-in');
					io.disconnect();
				}
			}
		},
		{ threshold: 0.08, rootMargin: '0px 0px -40px 0px' }
	);
	io.observe(node);
	return {
		destroy() {
			io.disconnect();
		}
	};
}
