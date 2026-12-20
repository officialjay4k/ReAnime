import { dropStore, isLocalTarget } from './store';

export default function globalTeardown(): void {
	const base = process.env.BASE_URL ?? process.env.VISUAL_BASE_URL ?? 'http://127.0.0.1:12003';
	if (isLocalTarget(base)) dropStore();
}
