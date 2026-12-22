/** Name colour by level, matching the plate colours the reference uses. */
export const RANK_COLORS: [number, string][] = [
	[100, '#dbeafe'],
	[80, '#fbbf24'],
	[70, '#d946ef'],
	[60, '#ef4444'],
	[50, '#10b981'],
	[40, '#14b8a6'],
	[30, '#eab308'],
	[20, '#06b6d4'],
	[10, '#f97316'],
	[0, '#a3e635']
];

export const rankColor = (level = 1) => RANK_COLORS.find(([min]) => level >= min)?.[1] ?? '#a3e635';
