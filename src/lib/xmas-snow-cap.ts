/**
 * The snow cap the reference draws over an active server button in Christmas
 * mode: a `.xf-cap` element inside the button, `top:-8px;height:17px`, filled
 * with this SVG at `background-size:100% 100%`. The artwork is the site's own,
 * taken from the cap it renders on `button.server-btn-enhanced`.
 *
 * The reference regenerates the SVG at the button's measured width; the path is
 * drawn in a 74-wide box and the element stretches it, which is what
 * `preserveAspectRatio='none'` does here for any other width.
 */
const PATH =
	"M14.2 2.6C18.0 2.4 20.5 5.5 23.7 5.7C27.0 5.8 29.9 3.3 33.7 3.4C37.6 3.5 42.1 6.5 47.0 6.4C51.9 6.3 58.9 2.5 63.3 2.5C67.7 2.6 71.7 5.7 73.3 6.8C74.9 7.9 73.4 8.8 72.9 9.4C72.5 10.0 74.1 10.3 70.6 10.5C67.1 10.7 59.2 10.9 52.0 10.8C44.8 10.8 35.7 10.4 27.6 10.4C19.5 10.3 7.8 10.7 3.4 10.5C-1.0 10.3 1.6 10.0 1.1 9.4C0.7 8.8 -1.5 7.9 0.7 6.8C2.9 5.7 10.3 2.8 14.2 2.6Z";

export function snowCap(width = 74): string {
	const w = Math.max(24, Math.round(width * 10) / 10);
	const svg =
		`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='17' viewBox='0 0 74 17' preserveAspectRatio='none'>` +
		"<defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'>" +
		"<stop offset='0' stop-color='#fff'/><stop offset='.42' stop-color='#fff'/>" +
		"<stop offset='.8' stop-color='#d6e9fb'/><stop offset='1' stop-color='#b4d5f4'/>" +
		'</linearGradient></defs>' +
		`<path d='${PATH}' transform='translate(0 1.8)' fill='#08305f' fill-opacity='.36'/>` +
		`<path d='${PATH}' fill='url(#g)'/>` +
		'</svg>';
	// `encodeURIComponent` leaves quotes alone, and a raw `'` would end the
	// `url('...')` it is pasted into.
	return `data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, '%27')}`;
}

export const SNOW_CAP = snowCap();
