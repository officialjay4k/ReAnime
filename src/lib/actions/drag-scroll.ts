/**
 * Drag-to-scroll for the horizontal rails.
 *
 * A mouse cannot swipe, so a rail that only answers the wheel reads as a still
 * image. The rail takes a grab cursor, follows the pointer once it has moved past a
 * few pixels, and swallows the click that ends a drag so a card is not opened by
 * accident when the pointer was only panning.
 */
export function dragScroll(node: HTMLElement) {
	let startX = 0;
	let startLeft = 0;
	let down = false;
	let moved = false;

	const onDown = (e: PointerEvent) => {
		if (e.button !== 0) return;
		down = true;
		moved = false;
		startX = e.clientX;
		startLeft = node.scrollLeft;
	};

	const onMove = (e: PointerEvent) => {
		if (!down) return;
		const dx = e.clientX - startX;
		if (!moved && Math.abs(dx) > 4) {
			moved = true;
			node.style.cursor = 'grabbing';
			node.style.userSelect = 'none';
			node.setPointerCapture?.(e.pointerId);
		}
		if (moved) {
			node.scrollLeft = startLeft - dx;
			e.preventDefault();
		}
	};

	const end = () => {
		if (!down) return;
		down = false;
		node.style.cursor = 'grab';
		node.style.userSelect = '';
		// The click that follows a drag belongs to the pan, not to the card under it.
		if (moved) setTimeout(() => (moved = false), 0);
	};

	const onClick = (e: MouseEvent) => {
		if (!moved) return;
		e.preventDefault();
		e.stopPropagation();
	};

	node.style.cursor = 'grab';
	node.addEventListener('pointerdown', onDown);
	node.addEventListener('pointermove', onMove);
	node.addEventListener('pointerup', end);
	node.addEventListener('pointercancel', end);
	node.addEventListener('pointerleave', end);
	node.addEventListener('click', onClick, true);

	return {
		destroy() {
			node.removeEventListener('pointerdown', onDown);
			node.removeEventListener('pointermove', onMove);
			node.removeEventListener('pointerup', end);
			node.removeEventListener('pointercancel', end);
			node.removeEventListener('pointerleave', end);
			node.removeEventListener('click', onClick, true);
		}
	};
}
