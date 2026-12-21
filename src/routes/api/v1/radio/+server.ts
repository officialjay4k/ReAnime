import { json } from '@sveltejs/kit';
import type { RequestHandler } from '@sveltejs/kit';
import { radio } from '$lib/server/radio';

export const GET: RequestHandler = async () => json(await radio.state());
