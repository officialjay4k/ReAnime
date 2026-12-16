/**
 * Christmas look state. Mirrors the original's persistence: a `xmasTheme`
 * cookie, `project_r_xmas_theme` localStorage flag, a `project_r_xmas_hint`
 * one-shot hint and a snowfall amount (0 = off, 100 = full).
 */
const THEME_KEY = 'project_r_xmas_theme';
const HINT_KEY = 'project_r_xmas_hint';

function readCookie(name: string): string | null {
        const m = document.cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
        return m ? m[1] : null;
}

function writeCookie(name: string, value: string) {
        document.cookie = `${name}=${value}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
}

class XmasState {
        enabled = $state(false);
        amount = $state(100);
        hintSeen = $state(false);
        arriving = $state(false);
        ready = $state(false);

        init() {
                if (this.ready || typeof document === 'undefined') return;
                this.ready = true;
                try {
                        const cookie = readCookie('xmasTheme');
                        const stored = localStorage.getItem(THEME_KEY);
                        const rawAmount = localStorage.getItem('project_r_xmas_amount');
                        const amount = rawAmount === null ? NaN : Number(rawAmount);
                        this.hintSeen = localStorage.getItem(HINT_KEY) !== null;
                        if (Number.isFinite(amount) && amount >= 0 && amount <= 100) this.amount = amount;
                        this.enabled = cookie === '1' || (cookie === null && stored === '1');
                } catch {
                        this.enabled = false;
                }
                this.apply();
        }

        apply() {
                if (typeof document === 'undefined') return;
                const root = document.documentElement;
                root.classList.toggle('xmas', this.enabled);
                root.classList.toggle('xf-caps', this.enabled);
                root.dataset.xmasOn = this.enabled ? '1' : '0';
                root.dataset.xmasAmount = String(this.amount);
                if (this.enabled) root.setAttribute('data-xmas-style', 'frost');
                else root.removeAttribute('data-xmas-style');
        }

        setEnabled(on: boolean, withArrival = true) {
                this.enabled = on;
                if (on && this.amount <= 0) this.amount = 100;
                try {
                        writeCookie('xmasTheme', on ? '1' : '0');
                        localStorage.setItem(THEME_KEY, on ? '1' : '0');
                } catch {}
                this.apply();
                if (on && withArrival) this.arrive();
        }

        toggle() {
                this.setEnabled(!this.enabled);
        }

        setAmount(value: number) {
                this.amount = Math.max(0, Math.min(100, value));
                try {
                        localStorage.setItem('project_r_xmas_amount', String(this.amount));
                } catch {}
                if (this.amount > 0 && !this.enabled) this.setEnabled(true);
                if (this.amount === 0 && this.enabled) this.setEnabled(false, false);
        }

        markHintSeen() {
                this.hintSeen = true;
                try {
                        localStorage.setItem(HINT_KEY, '1');
                } catch {}
        }

        arrive() {
                if (typeof document === 'undefined') return;
                const root = document.documentElement;
                root.classList.remove('xmas-arrive');
                void root.offsetWidth;
                root.classList.add('xmas-arrive');
                this.arriving = true;
                setTimeout(() => {
                        root.classList.remove('xmas-arrive');
                        this.arriving = false;
                }, 4200);
        }
}

export const xmas = new XmasState();
