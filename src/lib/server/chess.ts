/**
 * The Hall: chess tables settled in Selenite, ranked or casual.
 *
 * Board state is a move list; the FEN is always replayed through chess.js so a
 * client can never hand us an illegal position. Ratings are plain Elo (K=24,
 * floor 100) and the house takes a cut of every staked pot.
 */
import { Chess } from 'chess.js';
import { db, save, uid, type DB, type User } from '$lib/server/db';

export const HOUSE_CUT = 10;
export const MINUTES = 10;
export const STAKE_MIN = 5;
export const STAKE_MAX = 500;

export type ChessMode = 'stake' | 'ranked' | 'casual';

export interface ChessTable {
	id: string;
	host_id: string;
	mode: ChessMode;
	stake: number;
	color: 'white' | 'black' | 'random';
	created_at: string;
	taken: boolean;
	game_id?: string;
}

export interface ChessGame {
	id: string;
	table_id: string | null;
	mode: ChessMode;
	stake: number;
	white_id: string;
	black_id: string;
	moves: string[];
	/** Remaining time per side in ms, plus when the side to move was handed the clock. */
	clocks?: { white: number; black: number };
	turn_started_at?: string;
	status: 'playing' | 'finished';
	result?: 'white' | 'black' | 'draw';
	method?: string;
	created_at: string;
	finished_at?: string;
}

const tables = (): ChessTable[] =>
	((db() as DB & { chess_tables?: ChessTable[] }).chess_tables ??= []);
const games = (): ChessGame[] => ((db() as DB & { chess_games?: ChessGame[] }).chess_games ??= []);

export const ratingOf = (user: User): number =>
	(user as User & { chess_rating?: number }).chess_rating ?? 1200;

const setRating = (user: User, rating: number) => {
	(user as User & { chess_rating?: number }).chess_rating = Math.max(100, Math.round(rating));
};

/** Elo, K=24. Expected score uses the usual logistic curve. */
export const elo = (mine: number, theirs: number, score: 0 | 0.5 | 1): number => {
	const expected = 1 / (1 + 10 ** ((theirs - mine) / 400));
	return mine + 24 * (score - expected);
};

type ChessRecord = User & {
	chess_wins?: number;
	chess_losses?: number;
	chess_draws?: number;
	chess_games?: number;
};

const name = (user: User) => user.display_name || user.username;

const publicName = (user?: User) =>
	user ? { id: user.id, name: name(user), pfp: user.pfp || '' } : null;

const chair = (game: ChessGame, user: User) => {
	if (game.white_id === user.id) return 'white' as const;
	if (game.black_id === user.id) return 'black' as const;
	return null;
};

const boardOf = (game: ChessGame) => {
	const chess = new Chess();
	for (const move of game.moves) chess.move(move);
	return chess;
};

export const replay = (moves: string[]): Chess => {
	const chess = new Chess();
	for (const move of moves) chess.move(move);
	return chess;
};

/** Open tables, live games and the finished-game feed, shaped like upstream. */
export const hallPayload = () => {
	const store = db();
	const now = Date.now();
	const ranked = [...store.users]
		.filter((u) => ratingOf(u) !== 1200 || (u as User & { chess_games?: number }).chess_games)
		.map((u) => {
			const row = u as User & {
				chess_wins?: number;
				chess_losses?: number;
				chess_draws?: number;
				chess_games?: number;
			};
			const wins = row.chess_wins ?? 0;
			const losses = row.chess_losses ?? 0;
			const draws = row.chess_draws ?? 0;
			return {
				draws,
				games: wins + losses + draws,
				losses,
				name: name(u),
				pfp: u.pfp || '',
				rating: ratingOf(u),
				wins
			};
		})
		.filter((row) => row.games > 0)
		.sort((a, b) => b.rating - a.rating)
		.slice(0, 10)
		.map((row, i) => ({ ...row, rank: i + 1 }));

	const open = tables()
		.filter((t) => !t.taken)
		.sort((a, b) => +new Date(a.created_at) - +new Date(b.created_at))
		.map((t) => {
			const host = store.users.find((u) => u.id === t.host_id);
			return {
				id: t.id,
				mode: t.mode,
				stake: t.stake,
				color: t.color,
				created_at: t.created_at,
				waiting_ms: now - +new Date(t.created_at),
				host: publicName(host),
				host_rating: host ? ratingOf(host) : 1200
			};
		});

	const live = games()
		.filter((g) => g.status === 'playing')
		.map((g) => {
			const white = store.users.find((u) => u.id === g.white_id);
			const black = store.users.find((u) => u.id === g.black_id);
			return {
				id: g.id,
				mode: g.mode,
				stake: g.stake,
				white: publicName(white),
				black: publicName(black),
				created_at: g.created_at
			};
		});

	const recent = games()
		.filter((g) => g.status === 'finished')
		.sort(
			(a, b) => +new Date(b.finished_at ?? b.created_at) - +new Date(a.finished_at ?? a.created_at)
		)
		.slice(0, 24)
		.map((g) => {
			const store = db();
			const white = store.users.find((u) => u.id === g.white_id);
			const black = store.users.find((u) => u.id === g.black_id);
			const winnerId = g.result === 'white' ? g.white_id : g.result === 'black' ? g.black_id : null;
			const winner = store.users.find((u) => u.id === winnerId);
			const loser = store.users.find(
				(u) => u.id === (winnerId === g.white_id ? g.black_id : g.white_id)
			);
			const prize = g.mode === 'stake' ? Math.round(g.stake * 2 * (1 - HOUSE_CUT / 100)) : 0;
			return {
				at: +new Date(g.finished_at ?? g.created_at),
				fen: replay(g.moves).fen(),
				gained: 0,
				id: g.id,
				loser: loser ? name(loser) : '',
				lost: g.mode === 'stake' ? g.stake : 0,
				method: g.method ?? 'resignation',
				mode: g.mode,
				moves: Math.ceil(g.moves.length / 2),
				net: prize ? prize - g.stake : 0,
				prize,
				winner: winner ? name(winner) : '',
				winnerPfp: winner?.pfp || '',
				white: white ? name(white) : '',
				black: black ? name(black) : ''
			};
		});

	return {
		houseCutPercent: HOUSE_CUT,
		ladder: ranked,
		live,
		looking: open.length,
		minutes: MINUTES,
		open,
		playing: live.length,
		recent,
		stakeMax: STAKE_MAX,
		stakeMin: STAKE_MIN
	};
};

export const openTable = (user: User, body: Record<string, unknown>) => {
	const mode = (['stake', 'ranked', 'casual'] as const).includes(body.mode as ChessMode)
		? (body.mode as ChessMode)
		: 'casual';
	const stake = mode === 'stake' ? Math.round(Number(body.stake ?? 0)) : 0;

	if (mode === 'stake') {
		if (!Number.isFinite(stake) || stake < STAKE_MIN || stake > STAKE_MAX)
			return { error: `A stake is ${STAKE_MIN} to ${STAKE_MAX} Selenite` };
		if (user.selenite < stake) return { error: 'Not enough Selenite for that stake' };
	}

	const mine = tables().filter((t) => t.host_id === user.id && !t.taken);
	if (mine.length) return { error: 'You already have a table open', table: mine[0] };

	const table: ChessTable = {
		id: uid(10),
		host_id: user.id,
		mode,
		stake,
		color: (['white', 'black', 'random'] as const).includes(body.color as 'white')
			? (body.color as 'white')
			: 'random',
		created_at: new Date().toISOString(),
		taken: false
	};
	tables().push(table);
	save();
	return { table };
};

export const closeTable = (user: User, id: string) => {
	const store = db() as DB & { chess_tables?: ChessTable[] };
	store.chess_tables = (store.chess_tables ?? []).filter(
		(t) => !(t.id === id && t.host_id === user.id)
	);
	save();
	return { success: true };
};

const settle = (game: ChessGame, result: 'white' | 'black' | 'draw', method: string) => {
	const store = db();
	const white = store.users.find((u) => u.id === game.white_id);
	const black = store.users.find((u) => u.id === game.black_id);
	game.status = 'finished';
	game.result = result;
	game.method = method;
	game.finished_at = new Date().toISOString();

	const score = (u?: User): 0 | 0.5 | 1 | null => {
		if (!u) return null;
		if (result === 'draw') return 0.5;
		const side = u.id === game.white_id ? 'white' : 'black';
		return side === result ? 1 : 0;
	};

	if (white && black) {
		const ws = score(white) ?? 0;
		const bs = score(black) ?? 0;
		const whiteRating = elo(ratingOf(white), ratingOf(black), ws);
		const blackRating = elo(ratingOf(black), ratingOf(white), bs);
		setRating(white, whiteRating);
		setRating(black, blackRating);
	}

	const tally = (u: User | undefined, outcome: 0 | 0.5 | 1) => {
		if (!u) return;
		const row = u as ChessRecord;
		row.chess_games = (row.chess_games ?? 0) + 1;
		if (outcome === 1) row.chess_wins = (row.chess_wins ?? 0) + 1;
		else if (outcome === 0.5) row.chess_draws = (row.chess_draws ?? 0) + 1;
		else row.chess_losses = (row.chess_losses ?? 0) + 1;
	};
	tally(white, score(white) ?? 0);
	tally(black, score(black) ?? 0);

	if (game.mode === 'stake') {
		const prize = Math.round(game.stake * 2 * (1 - HOUSE_CUT / 100));
		if (result === 'draw') {
			if (white) white.selenite += Math.round(game.stake * (1 - HOUSE_CUT / 100));
			if (black) black.selenite += Math.round(game.stake * (1 - HOUSE_CUT / 100));
		} else if (white && black) {
			const winner = result === 'white' ? white : black;
			winner.selenite += prize;
		}
	}
	save();
	return game;
};

export const joinTable = (user: User, id: string) => {
	const store = db();
	const table = tables().find((t) => t.id === id && !t.taken);
	if (!table) return { error: 'That table is gone' };
	if (table.host_id === user.id) return { error: 'You are sitting at this table' };
	if (table.mode === 'stake' && user.selenite < table.stake)
		return { error: 'Not enough Selenite for that stake' };

	const host = store.users.find((u) => u.id === table.host_id);
	if (!host) return { error: 'The host left' };
	if (table.mode === 'stake') {
		host.selenite -= table.stake;
		user.selenite -= table.stake;
	}

	const hostIsWhite =
		table.color === 'white' ? true : table.color === 'black' ? false : Math.random() < 0.5;
	const game: ChessGame = {
		id: uid(10),
		table_id: table.id,
		mode: table.mode,
		stake: table.stake,
		white_id: hostIsWhite ? host.id : user.id,
		black_id: hostIsWhite ? user.id : host.id,
		moves: [],
		status: 'playing',
		created_at: new Date().toISOString()
	};
	table.taken = true;
	table.game_id = game.id;
	games().push(game);
	save();
	return { game: { ...game, fen: new Chess().fen(), your_color: chair(game, user) } };
};

export const gameView = (id: string, viewer?: User | null) => {
	const game = games().find((g) => g.id === id);
	if (!game) return null;
	const store = db();
	const chess = boardOf(game);
	const white = store.users.find((u) => u.id === game.white_id);
	const black = store.users.find((u) => u.id === game.black_id);
	return {
		...game,
		fen: chess.fen(),
		turn: chess.turn() === 'w' ? 'white' : 'black',
		legal: chess.moves({ verbose: true }).map((m) => `${m.from}${m.to}${m.promotion ?? ''}`),
		last: game.moves.at(-1) ?? null,
		clocks: game.clocks ?? { white: MINUTES * 60_000, black: MINUTES * 60_000 },
		turn_started_at: game.turn_started_at,
		your_color: viewer ? chair(game, viewer) : null,
		white_player: publicName(white),
		black_player: publicName(black),
		white_rating: white ? ratingOf(white) : null,
		black_rating: black ? ratingOf(black) : null
	};
};

/** `move` is a verbose chess.js object shape: from/to/promotion. */
export const playMove = (user: User, id: string, body: Record<string, unknown>) => {
	const game = games().find((g) => g.id === id);
	if (!game) return { error: 'No such game' };
	if (game.status !== 'playing') return { error: 'That game is over' };
	if (chair(game, user) === null) return { error: 'You are not seated at this board' };

	const chess = boardOf(game);
	const side = chess.turn() === 'w' ? 'white' : 'black';
	if (chair(game, user) !== side) return { error: 'It is not your move' };

	let move;
	try {
		move = chess.move({
			from: String(body.from ?? ''),
			to: String(body.to ?? ''),
			promotion: (body.promotion as string) || undefined
		});
	} catch {
		return { error: 'Illegal move' };
	}
	if (!move) return { error: 'Illegal move' };
	game.moves.push(move.san);

	if (chess.isCheckmate()) settle(game, side, 'checkmate');
	else if (chess.isStalemate()) settle(game, 'draw', 'stalemate');
	else if (chess.isInsufficientMaterial()) settle(game, 'draw', 'insufficient material');
	else if (chess.isThreefoldRepetition()) settle(game, 'draw', 'repetition');
	else if (chess.isDraw()) settle(game, 'draw', 'fifty-move rule');
	else save();

	return { game: gameView(id, user) };
};

export const resign = (user: User, id: string) => {
	const game = games().find((g) => g.id === id);
	if (!game) return { error: 'No such game' };
	const side = chair(game, user);
	if (!side) return { error: 'You are not seated at this board' };
	if (game.status !== 'playing') return { error: 'That game is over' };
	settle(game, side === 'white' ? 'black' : 'white', 'resignation');
	return { game: gameView(id, user) };
};

export const offerDraw = (user: User, id: string) => {
	const game = games().find((g) => g.id === id);
	if (!game) return { error: 'No such game' };
	if (!chair(game, user)) return { error: 'You are not seated at this board' };
	settle(game, 'draw', 'agreement');
	return { game: gameView(id, user) };
};

export const myTable = (user: User) => {
	const table = tables().find((t) => t.host_id === user.id && !t.taken) ?? null;
	const active = games().find(
		(g) => g.status === 'playing' && (g.white_id === user.id || g.black_id === user.id)
	);
	return { table, active: active ? gameView(active.id, user) : null };
};
