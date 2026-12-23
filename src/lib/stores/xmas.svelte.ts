/**
 * Christmas look. Cookie `xmasTheme` mirrors `project_r_xmas_theme`, the amount
 * lives in `project_r_xmas_amount`, and `project_r_xmas_hint` marks the tip as
 * seen. Toggling runs the freeze/thaw overlay on the original's timings.
 */
const THEME_COOKIE = 'xmasTheme';
const THEME_KEY = 'project_r_xmas_theme';
const AMOUNT_KEY = 'project_r_xmas_amount';
const STYLE_KEY = 'project_r_xmas_style';
const HINT_KEY = 'project_r_xmas_hint';

export const FREEZE = { snow: 3450, swap: 1640, crack: 1900, shatter: 2250, end: 3700 } as const;
export const THAW = { swap: 520, end: 2180 } as const;
const ARRIVE_MS = 5700;

function readCookie(name: string): string | null {
	const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
	return m ? m[1] : null;
}

function writeCookie(name: string, value: string) {
	document.cookie = `${name}=${value}; path=/; max-age=315360000; SameSite=Lax`;
}

class XmasState {
	enabled = $state(false);
	amount = $state(100);
	hintSeen = $state(false);
	style = $state('frost');
	phase = $state<'freeze' | 'thaw' | null>(null);
	origin = $state<{ x: number; y: number } | null>(null);
	arriving = $state(false);
	ready = $state(false);

	private timers: ReturnType<typeof setTimeout>[] = [];

	init(serverEnabled?: boolean) {
		// Without a document there is nothing to read, but the server still has to answer: the
		// first paint it ships is the one the visitor sees. The module outlives a request there,
		// so the answer is written on every call and never remembered.
		if (typeof document === 'undefined') {
			this.enabled = serverEnabled === true;
			return;
		}
		if (this.ready) return;
		this.ready = true;
		try {
			const cookie = readCookie(THEME_COOKIE);
			const stored = localStorage.getItem(THEME_KEY);
			// `Number(null)` is 0, so a first-time visitor with no stored amount was read
			// as a deliberate zero and got no flakes at all until they touched the slider.
			const storedAmount = localStorage.getItem(AMOUNT_KEY);
			const rawAmount = storedAmount === null ? NaN : Number(storedAmount);
			this.hintSeen = localStorage.getItem(HINT_KEY) !== null;
			if (Number.isFinite(rawAmount)) this.amount = Math.min(100, Math.max(0, rawAmount));
			const storedStyle = localStorage.getItem(STYLE_KEY);
			if (storedStyle) this.style = storedStyle;
			const chosen = cookie !== null || stored !== null;
			// The original ships the Christmas look as an opt-in, so a fresh visitor in
			// December still gets the default green theme.
			this.enabled = chosen ? (cookie ?? stored) === '1' : false;
		} catch {
			this.enabled = false;
		}
		// Zero snow is a valid choice: the decorations stay, the flakes stop.
		this.apply();
	}

	private apply() {
		if (typeof document === 'undefined') return;
		const root = document.documentElement;
		root.classList.toggle('xmas', this.enabled);
		if (this.enabled) root.setAttribute('data-xmas-style', this.style);
		else root.removeAttribute('data-xmas-style');
	}

	private persist() {
		try {
			writeCookie(THEME_COOKIE, this.enabled ? '1' : '0');
			localStorage.setItem(THEME_KEY, this.enabled ? '1' : '0');
			localStorage.setItem(STYLE_KEY, this.style);
		} catch {}
	}

	private clearTimers() {
		this.timers.forEach(clearTimeout);
		this.timers = [];
	}

	private later(fn: () => void, ms: number) {
		this.timers.push(setTimeout(fn, ms));
	}

	setEnabled(on: boolean, origin?: { x: number; y: number } | null, force = false) {
		if (typeof document === 'undefined') return;
		if (on === this.enabled && !force) return;
		const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		this.clearTimers();
		this.enabled = on;

		const root = document.documentElement;
		// clearTimers() above cancels the timer that would drop the arrival class, so a
		// switch-off during the arrival left `<html class="xmas-arrive">` stuck forever.
		if (!on) {
			root.classList.remove('xmas-arrive');
			this.arriving = false;
		}
		if (reduce) {
			this.phase = null;
			this.apply();
			this.persist();
			if (on) this.triggerArrival();
			return;
		}
		// The flakes mount as soon as `enabled` flips, so the root class must be there
		// too; leaving it to the swap timer painted snow over the plain theme first.
		if (on) this.apply();
		this.origin = origin ?? { x: window.innerWidth / 2, y: window.innerHeight * 0.12 };
		this.phase = on ? 'freeze' : 'thaw';
		const swapAt = on ? FREEZE.swap : THAW.swap;
		const endAt = on ? FREEZE.end : THAW.end;
		this.later(() => {
			root.classList.add('xmas-swap');
			this.apply();
			this.persist();
			requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('xmas-swap')));
		}, swapAt);
		if (on) this.later(() => this.triggerArrival(), FREEZE.snow);
		this.later(() => {
			this.phase = null;
			this.origin = null;
		}, endAt);
		if (on)
			this.later(() => {
				this.apply();
			}, swapAt + 1000);
	}

	toggle(origin?: { x: number; y: number } | null) {
		this.setEnabled(!this.enabled, origin);
	}

	setAmount(value: number) {
		this.amount = Math.min(100, Math.max(0, Math.round(value / 5) * 5));
		try {
			localStorage.setItem(AMOUNT_KEY, String(this.amount));
		} catch {}
		// Dragging the amount to zero thins the snow to nothing; it must not switch the
		// whole Christmas look off, which is what the reference keeps.
		if (this.amount > 0 && !this.enabled) this.setEnabled(true);
	}

	markHintSeen() {
		this.hintSeen = true;
		try {
			localStorage.setItem(HINT_KEY, '1');
		} catch {}
	}

	private triggerArrival() {
		const root = document.documentElement;
		root.classList.add('xmas-arrive');
		this.arriving = true;
		this.later(() => {
			root.classList.remove('xmas-arrive');
			this.arriving = false;
		}, ARRIVE_MS);
	}
}

export const xmas = new XmasState();
