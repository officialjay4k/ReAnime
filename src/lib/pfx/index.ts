// Profile effects, ported one for one from reanime.cz. Each effect is a lazy
// module holding the CSS it injects plus the three HTML fragments it renders:
// `b` across the banner, `ab` behind the avatar and `af` in front of it.
// The CSS in each module is scoped to `.pfx-<id>` so several can coexist.

export interface PfxModule {
	/** Milliseconds the opening beat lasts before the scene settles. */
	t0: number;
	b: string;
	ab: string;
	af: string;
	css: string;
}

export const PFX_COLORS: Record<string, string> = {
	sakura: '#f472b6',
	starfall: '#7dd3fc',
	kochou: '#c084fc',
	koi: '#fb7185',
	kurage: '#67e8f9',
	cinder: '#fb923c',
	raijin: '#a5b4fc',
	crimson: '#ef4444',
	hanabi: '#fbbf24',
	frost: '#93c5fd',
	arcana: '#fbbf24',
	kitsune: '#fde68a',
	oni: '#e879f9',
	onmyo: '#e4e4e7',
	seraph: '#fde68a',
	rift: '#c084fc',
	coronation: '#fbbf24',
	phoenix: '#38bdf8',
	limit: '#fde047',
	tenbatsu: '#fde68a',
	eclipse: '#bae6fd',
	fallen: '#a78bfa',
	ryu: '#f97316',
	supernova: '#e879f9',
	singularity: '#fde68a'
};

type Loader = () => Promise<{ default: PfxModule }>;

const LOADERS: Record<string, Loader> = {
	arcana: () => import('./arcana'),
	cinder: () => import('./cinder'),
	coronation: () => import('./coronation'),
	crimson: () => import('./crimson'),
	eclipse: () => import('./eclipse'),
	fallen: () => import('./fallen'),
	frost: () => import('./frost'),
	hanabi: () => import('./hanabi'),
	kitsune: () => import('./kitsune'),
	kochou: () => import('./kochou'),
	koi: () => import('./koi'),
	kurage: () => import('./kurage'),
	limit: () => import('./limit'),
	oni: () => import('./oni'),
	onmyo: () => import('./onmyo'),
	phoenix: () => import('./phoenix'),
	raijin: () => import('./raijin'),
	rift: () => import('./rift'),
	ryu: () => import('./ryu'),
	sakura: () => import('./sakura'),
	seraph: () => import('./seraph'),
	singularity: () => import('./singularity'),
	starfall: () => import('./starfall'),
	supernova: () => import('./supernova'),
	tenbatsu: () => import('./tenbatsu')
};

export const PFX_IDS = Object.keys(LOADERS);

let baseCss: Promise<{ default: string }> | null = null;
const loaded = new Map<string, Promise<PfxModule | null>>();

function inject(key: string, css: string) {
	if (typeof document === 'undefined') return;
	if (document.querySelector(`style[data-pfx="${key}"]`)) return;
	const tag = document.createElement('style');
	tag.dataset.pfx = key;
	tag.textContent = css;
	document.head.appendChild(tag);
}

/** Load an effect's CSS and fragments. Resolves null for unknown ids. */
export function loadPfx(id: string): Promise<PfxModule | null> {
	const loader = LOADERS[id];
	if (!loader) return Promise.resolve(null);

	baseCss ??= import('./base');
	const cached = loaded.get(id);
	if (cached) return cached;

	const promise = Promise.all([loader(), baseCss])
		.then(([mod, base]) => {
			inject('base', base.default);
			inject(id, mod.default.css);
			return mod.default;
		})
		.catch(() => {
			loaded.delete(id);
			return null;
		});

	loaded.set(id, promise);
	return promise;
}
