/**
 * Per-rarity shop-card theming, matching the store's own palette: each rarity
 * sets a glow, halo, badge gradient and button gradient through CSS variables
 * on the card wrapper.
 */
export interface RarityTheme {
	label: string;
	glow: string;
	halo: string;
	rimHover: string;
	badgeBg: string;
	badgeText: string;
	badgeBorder: string;
	badgeShadow: string;
	buttonBg: string;
	buttonHover: string;
	buttonText: string;
	buttonShadow: string;
}

const COMMON: RarityTheme = {
	label: 'COMMON',
	glow: 'rgba(255, 255, 255, 0.08)',
	halo: 'radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.06) 0%, transparent 68%)',
	rimHover: 'rgba(255, 255, 255, 0.3)',
	badgeBg: 'rgba(255, 255, 255, 0.1)',
	badgeText: '#9ca3af',
	badgeBorder: 'rgba(255, 255, 255, 0.15)',
	badgeShadow: 'none',
	buttonBg: 'rgba(255, 255, 255, 0.92)',
	buttonHover: '#ffffff',
	buttonText: '#0f172a',
	buttonShadow: '0 4px 12px rgba(0, 0, 0, 0.4)'
};

const THEMES: Record<string, RarityTheme> = {
	ultra_mythic: {
		label: 'ULTRA MYTHIC',
		glow: 'rgba(244, 63, 94, 0.45)',
		halo: 'radial-gradient(circle at 50% 50%, rgba(244, 63, 94, 0.3) 0%, rgba(245, 158, 11, 0.12) 48%, transparent 72%)',
		rimHover: 'rgba(251, 113, 133, 0.8)',
		badgeBg: 'linear-gradient(135deg, #ffe4e6 0%, #f43f5e 50%, #f59e0b 100%)',
		badgeText: '#1a0407',
		badgeBorder: 'rgba(255, 228, 230, 0.75)',
		badgeShadow: '0 2px 12px rgba(244, 63, 94, 0.45)',
		buttonBg: 'linear-gradient(135deg, #fb7185, #f59e0b)',
		buttonHover: 'linear-gradient(135deg, #f43f5e, #d97706)',
		buttonText: '#1a0407',
		buttonShadow: '0 4px 14px rgba(244, 63, 94, 0.4)'
	},
	mythic: {
		label: 'MYTHIC',
		glow: 'rgba(251, 191, 36, 0.4)',
		halo: 'radial-gradient(circle at 50% 50%, rgba(251, 191, 36, 0.28) 0%, rgba(245, 158, 11, 0.1) 48%, transparent 72%)',
		rimHover: 'rgba(251, 191, 36, 0.75)',
		badgeBg: 'linear-gradient(135deg, #fef08a 0%, #f59e0b 55%, #b45309 100%)',
		badgeText: '#181002',
		badgeBorder: 'rgba(254, 240, 138, 0.7)',
		badgeShadow: '0 2px 10px rgba(245, 158, 11, 0.4)',
		buttonBg: 'linear-gradient(135deg, #fbbf24, #f59e0b)',
		buttonHover: 'linear-gradient(135deg, #f59e0b, #d97706)',
		buttonText: '#181002',
		buttonShadow: '0 4px 14px rgba(245, 158, 11, 0.35)'
	},
	legendary: {
		label: 'LEGENDARY',
		glow: 'rgba(168, 85, 247, 0.4)',
		halo: 'radial-gradient(circle at 50% 50%, rgba(168, 85, 247, 0.28) 0%, rgba(139, 92, 246, 0.1) 48%, transparent 72%)',
		rimHover: 'rgba(192, 132, 252, 0.75)',
		badgeBg: 'linear-gradient(135deg, #e9d5ff 0%, #a855f7 55%, #6b21a8 100%)',
		badgeText: '#ffffff',
		badgeBorder: 'rgba(233, 213, 255, 0.55)',
		badgeShadow: '0 2px 10px rgba(168, 85, 247, 0.4)',
		buttonBg: 'linear-gradient(135deg, #a855f7, #8b5cf6)',
		buttonHover: 'linear-gradient(135deg, #8b5cf6, #7c3aed)',
		buttonText: '#ffffff',
		buttonShadow: '0 4px 14px rgba(168, 85, 247, 0.35)'
	},
	rare: {
		label: 'RARE',
		glow: 'rgba(59, 130, 246, 0.35)',
		halo: 'radial-gradient(circle at 50% 50%, rgba(59, 130, 246, 0.25) 0%, rgba(37, 99, 235, 0.1) 48%, transparent 72%)',
		rimHover: 'rgba(96, 165, 250, 0.7)',
		badgeBg: 'linear-gradient(135deg, #bae6fd 0%, #3b82f6 55%, #1d4ed8 100%)',
		badgeText: '#ffffff',
		badgeBorder: 'rgba(186, 230, 253, 0.55)',
		badgeShadow: '0 2px 10px rgba(59, 130, 246, 0.35)',
		buttonBg: 'linear-gradient(135deg, #3b82f6, #2563eb)',
		buttonHover: 'linear-gradient(135deg, #2563eb, #1d4ed8)',
		buttonText: '#ffffff',
		buttonShadow: '0 4px 14px rgba(59, 130, 246, 0.3)'
	},
	epic: {
		label: 'EPIC',
		glow: 'rgba(16, 185, 129, 0.4)',
		halo: 'radial-gradient(circle at 50% 50%, rgba(16, 185, 129, 0.26) 0%, rgba(5, 150, 105, 0.1) 48%, transparent 72%)',
		rimHover: 'rgba(52, 211, 153, 0.72)',
		badgeBg: 'linear-gradient(135deg, #a7f3d0 0%, #10b981 55%, #047857 100%)',
		badgeText: '#04140a',
		badgeBorder: 'rgba(167, 243, 208, 0.6)',
		badgeShadow: '0 2px 10px rgba(16, 185, 129, 0.4)',
		buttonBg: 'linear-gradient(135deg, #10b981, #059669)',
		buttonHover: 'linear-gradient(135deg, #059669, #047857)',
		buttonText: '#04140a',
		buttonShadow: '0 4px 14px rgba(16, 185, 129, 0.35)'
	}
};

export const rarityTheme = (rarity?: string): RarityTheme =>
	THEMES[(rarity ?? 'common').toLowerCase()] ?? COMMON;

export const rarityVars = (theme: RarityTheme) =>
	`--glow:${theme.glow};--halo:${theme.halo};--rim-hover:${theme.rimHover};` +
	`--badge-bg:${theme.badgeBg};--badge-text:${theme.badgeText};--badge-border:${theme.badgeBorder};` +
	`--badge-shadow:${theme.badgeShadow};--btn-bg:${theme.buttonBg};--btn-hover:${theme.buttonHover};` +
	`--btn-text:${theme.buttonText};--btn-shadow:${theme.buttonShadow}`;
