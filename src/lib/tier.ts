/** The level tiers the site draws, in ascending order. Level 1 lands on `basic`,
 *  so a brand-new account already shows an animated name plate. */
export type TierId =
| 'basic'
| 'bronze'
| 'silver'
| 'gold'
| 'platinum'
| 'emerald'
| 'ruby'
| 'diamond'
| 'radiant'
| 'eternal';

export interface Tier {
id: TierId;
label: string;
badgeBg: string;
badgeText: string;
cardBorder: string;
cardBg: string;
cardShadow: string;
accentBg: string;
accentText: string;
nameTrophyClass: string;
progressClass: string;
colorHex: string;
}

export const TIERS: Record<TierId, Tier> = {
basic: {
id: 'basic',
label: 'Basic',
badgeBg: 'bg-primary',
badgeText: 'text-black',
cardBorder: 'border-white/10',
cardBg: 'bg-black/70',
cardShadow: 'shadow-[0_4px_12px_rgba(0,0,0,0.8)]',
accentBg: 'bg-primary shadow-[0_0_8px_currentColor]',
accentText: 'text-primary drop-shadow-[0_0_4px_currentColor]',
nameTrophyClass: 'tier-trophy-basic',
progressClass: 'progress-basic',
colorHex: '#a3e635'
},
bronze: {
id: 'bronze',
label: 'Bronze',
badgeBg: 'bg-[#f97316]',
badgeText: 'text-black',
cardBorder: 'border-[#f97316]/40',
cardBg: 'bg-gradient-to-r from-[#431407]/90 to-[#7c2d12]/90',
cardShadow: 'shadow-[0_4px_10px_rgba(249,115,22,0.3)]',
accentBg: 'bg-[#f97316] shadow-[0_0_8px_#f97316]',
accentText: 'text-[#f97316] drop-shadow-[0_0_4px_#f97316]',
nameTrophyClass: 'tier-trophy-bronze',
progressClass: 'progress-bronze',
colorHex: '#f97316'
},
silver: {
id: 'silver',
label: 'Silver',
badgeBg: 'bg-[#06b6d4]',
badgeText: 'text-black',
cardBorder: 'border-[#06b6d4]/50',
cardBg: 'bg-gradient-to-r from-[#083344]/90 to-[#164e63]/90',
cardShadow: 'shadow-[0_4px_15px_rgba(6,182,212,0.4)]',
accentBg: 'bg-[#06b6d4] shadow-[0_0_8px_#06b6d4]',
accentText: 'text-[#06b6d4] drop-shadow-[0_0_6px_#06b6d4]',
nameTrophyClass: 'tier-trophy-silver',
progressClass: 'progress-silver',
colorHex: '#06b6d4'
},
gold: {
id: 'gold',
label: 'Gold',
badgeBg: 'bg-[#eab308]',
badgeText: 'text-black',
cardBorder: 'border-[#eab308]/60',
cardBg: 'bg-gradient-to-r from-[#422006]/90 to-[#713f12]/90',
cardShadow: 'shadow-[0_4px_20px_rgba(234,179,8,0.5)]',
accentBg: 'bg-[#eab308] shadow-[0_0_12px_#eab308]',
accentText: 'text-[#eab308] drop-shadow-[0_0_8px_#eab308]',
nameTrophyClass: 'tier-trophy-gold',
progressClass: 'progress-gold',
colorHex: '#eab308'
},
platinum: {
id: 'platinum',
label: 'Platinum',
badgeBg: 'bg-[#14b8a6]',
badgeText: 'text-black',
cardBorder: 'border-[#14b8a6]/60',
cardBg: 'bg-gradient-to-r from-[#042f2e]/90 to-[#115e59]/90',
cardShadow: 'shadow-[0_4px_20px_rgba(20,184,166,0.5)]',
accentBg: 'bg-[#14b8a6] shadow-[0_0_12px_#14b8a6]',
accentText: 'text-[#14b8a6] drop-shadow-[0_0_8px_#14b8a6]',
nameTrophyClass: 'tier-trophy-platinum',
progressClass: 'progress-platinum',
colorHex: '#14b8a6'
},
emerald: {
id: 'emerald',
label: 'Emerald',
badgeBg: 'bg-[#10b981]',
badgeText: 'text-black',
cardBorder: 'border-[#10b981]/60',
cardBg: 'bg-gradient-to-r from-[#022c22]/90 to-[#065f46]/90',
cardShadow: 'shadow-[0_4px_20px_rgba(16,185,129,0.5)]',
accentBg: 'bg-[#10b981] shadow-[0_0_12px_#10b981]',
accentText: 'text-[#10b981] drop-shadow-[0_0_8px_#10b981]',
nameTrophyClass: 'tier-trophy-emerald',
progressClass: 'progress-emerald',
colorHex: '#10b981'
},
ruby: {
id: 'ruby',
label: 'Ruby',
badgeBg: 'bg-[#ef4444]',
badgeText: 'text-black',
cardBorder: 'border-[#ef4444]/60',
cardBg: 'bg-gradient-to-r from-[#450a0a]/90 to-[#991b1b]/90',
cardShadow: 'shadow-[0_4px_20px_rgba(239,68,68,0.5)]',
accentBg: 'bg-[#ef4444] shadow-[0_0_12px_#ef4444]',
accentText: 'text-[#ef4444] drop-shadow-[0_0_8px_#ef4444]',
nameTrophyClass: 'tier-trophy-ruby',
progressClass: 'progress-ruby',
colorHex: '#ef4444'
},
diamond: {
id: 'diamond',
label: 'Diamond',
badgeBg: 'bg-[#d946ef]',
badgeText: 'text-black',
cardBorder: 'border-[#d946ef]/60',
cardBg: 'bg-gradient-to-r from-[#4a044e]/90 to-[#701a75]/90',
cardShadow: 'shadow-[0_4px_20px_rgba(217,70,239,0.5)]',
accentBg: 'bg-[#d946ef] shadow-[0_0_12px_#d946ef]',
accentText: 'text-[#d946ef] drop-shadow-[0_0_8px_#d946ef]',
nameTrophyClass: 'tier-trophy-diamond',
progressClass: 'progress-diamond',
colorHex: '#d946ef'
},
radiant: {
id: 'radiant',
label: 'Radiant',
badgeBg: 'bg-gradient-to-r from-[#fbbf24] via-[#f472b6] to-[#38bdf8]',
badgeText: 'text-black',
cardBorder: 'border-[#fbbf24]/60',
cardBg: 'bg-gradient-to-r from-[#4a044e]/90 via-[#450a0a]/90 to-[#022c22]/90',
cardShadow: 'shadow-[0_4px_20px_rgba(251,191,36,0.6)]',
accentBg: 'bg-[#fbbf24] shadow-[0_0_15px_#fbbf24]',
accentText: 'text-[#fbbf24] drop-shadow-[0_0_10px_#fbbf24]',
nameTrophyClass: 'tier-trophy-radiant',
progressClass: 'progress-radiant',
colorHex: '#fbbf24'
},
eternal: {
id: 'eternal',
label: 'Eternal',
badgeBg: 'bg-gradient-to-r from-[#dbeafe] via-[#93c5fd] to-[#818cf8]',
badgeText: 'text-black',
cardBorder: 'border-[#93c5fd]/60',
cardBg: 'bg-gradient-to-r from-[#020617]/90 via-[#172554]/90 to-[#1e1b4b]/90',
cardShadow: 'shadow-[0_4px_24px_rgba(147,197,253,0.5)]',
accentBg: 'bg-[#dbeafe] shadow-[0_0_16px_#60a5fa]',
accentText: 'text-[#dbeafe] drop-shadow-[0_0_10px_#60a5fa]',
nameTrophyClass: 'tier-trophy-eternal',
progressClass: 'progress-eternal',
colorHex: '#dbeafe'
}
};

/** The site's own thresholds: every ten levels up to 40, then 50/60/70/80/100. */
export function tierForLevel(level: number): Tier {
if (level >= 100) return TIERS.eternal;
if (level >= 80) return TIERS.radiant;
if (level >= 70) return TIERS.diamond;
if (level >= 60) return TIERS.ruby;
if (level >= 50) return TIERS.emerald;
if (level >= 40) return TIERS.platinum;
if (level >= 30) return TIERS.gold;
if (level >= 20) return TIERS.silver;
if (level >= 10) return TIERS.bronze;
return TIERS.basic;
}
