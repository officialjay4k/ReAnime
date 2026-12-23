/**
 * The one open menu on a page.
 *
 * A comment's More menu, a header account menu and a filter dropdown all ask this
 * registry before they open, so a second popup never sits on top of the first and a
 * click outside closes whichever one is up.
 */
let current = $state<string | null>(null);

export const popover = {
	get current() {
		return current;
	},
	/** True when this id is the one showing. */
	isOpen: (id: string) => current === id,
	open(id: string) {
		current = id;
	},
	toggle(id: string) {
		current = current === id ? null : id;
	},
	close() {
		current = null;
	}
};
