import { describe, it, expect, beforeEach } from 'vitest';
import { db, save, uid, type User } from '../src/lib/server/db';
import {
	elo,
	hallPayload,
	openTable,
	joinTable,
	playMove,
	resign,
	gameView,
	ratingOf,
	HOUSE_CUT
} from '../src/lib/server/chess';

let white: User;
let black: User;

function seat(name: string, selenite = 1000): User {
	const user: User = {
		id: uid(8),
		username: name,
		email: `${name}@test.invalid`,
		password: 'x',
		role: 'User',
		created_at: new Date().toISOString(),
		xp: 0,
		level: 1,
		selenite,
		pfp: '',
		banner: '',
		bio: '',
		avatarFrame: '',
		nameplate: '',
		profileEffect: '',
		title: '',
		isPrivate: false,
		showOnlineStatus: true,
		settings: {} as User['settings'],
		badges: [],
		streak: 0,
		last_claim: null,
		claimed_quests: []
	};
	db().users.push(user);
	save();
	return user;
}

beforeEach(() => {
	db().users = [];
	db().chess_tables = [];
	db().chess_games = [];
	save();
	white = seat('smoke-white');
	black = seat('smoke-black');
});

describe('elo', () => {
	it('moves the winner up and the loser down by the same amount', () => {
		const up = elo(1200, 1200, 1);
		const down = elo(1200, 1200, 0);
		expect(up).toBeGreaterThan(1200);
		expect(Math.round(up - 1200)).toBe(Math.round(1200 - down));
	});

	it('gives a draw to the lower-rated player', () => {
		expect(elo(1100, 1400, 0.5)).toBeGreaterThan(1100);
		expect(elo(1400, 1100, 0.5)).toBeLessThan(1400);
	});
});

describe('the hall', () => {
	it('lists an open table and counts it as looking', () => {
		const opened = openTable(white, { mode: 'casual' });
		expect(opened.table?.id).toBeTruthy();
		const hall = hallPayload();
		expect(hall.looking).toBe(1);
		expect(hall.open[0]?.host?.name).toBe('smoke-white');
	});

	it('refuses a stake outside the allowed range', () => {
		expect(openTable(white, { mode: 'stake', stake: 1 }).error).toBeTruthy();
		expect(openTable(white, { mode: 'stake', stake: 10_000 }).error).toBeTruthy();
		expect(openTable(white, { mode: 'stake', stake: 50 }).table?.stake).toBe(50);
	});

	it('will not let a host sit at their own table twice', () => {
		openTable(white, { mode: 'casual' });
		expect(openTable(white, { mode: 'casual' }).error).toBeTruthy();
	});
});

describe('a staked game', () => {
	it('takes both stakes, refuses an illegal move, and pays the winner', () => {
		openTable(white, { mode: 'stake', stake: 100 });
		const table = hallPayload().open[0];
		const joined = joinTable(black, table.id);
		const game = joined.game!;
		expect(game.id).toBeTruthy();

		const whiteSide = game.white_id === white.id ? white : black;
		const blackSide = whiteSide === white ? black : white;
		expect(whiteSide.selenite).toBe(900);
		expect(blackSide.selenite).toBe(900);

		const illegal = playMove(whiteSide, game.id, { from: 'e2', to: 'e5' });
		expect(illegal.error).toBeTruthy();

		const opening = playMove(whiteSide, game.id, { from: 'f2', to: 'f3' });
		expect(opening.error).toBeUndefined();

		const reply = playMove(blackSide, game.id, { from: 'e7', to: 'e5' });
		expect(reply.error).toBeUndefined();

		const mate = playMove(whiteSide, game.id, { from: 'g2', to: 'g4' });
		expect(mate.error).toBeUndefined();

		const finish = playMove(blackSide, game.id, { from: 'd8', to: 'h4' });
		expect(finish.error).toBeUndefined();

		const seated = gameView(game.id);
		expect(seated?.status).toBe('finished');
		expect(seated?.result).toBe('black');
		expect(seated?.method).toBe('checkmate');

		const prize = Math.round(100 * 2 * (1 - HOUSE_CUT / 100));
		expect(blackSide.selenite).toBe(900 + prize);
		expect(whiteSide.selenite).toBe(900);

		const hall = hallPayload();
		expect(hall.playing).toBe(0);
		expect(hall.recent[0]?.winner).toBe(blackSide.username);
		expect(hall.ladder.map((row) => row.name)).toContain(blackSide.username);
		expect(ratingOf(blackSide)).toBeGreaterThan(1200);
	});

	it('awards the game to the opponent when someone resigns', () => {
		openTable(white, { mode: 'ranked' });
		const table = hallPayload().open[0];
		const game = joinTable(black, table.id).game!;
		const first = game.white_id === white.id ? white : black;

		const done = resign(first, game.id);
		expect(done.error).toBeUndefined();
		const view = gameView(game.id, first);
		expect(view?.status).toBe('finished');
		expect(view?.method).toBe('resignation');
		expect(view?.result).toBe(game.white_id === first.id ? 'black' : 'white');
	});
});

describe('turns', () => {
	it('refuses a move out of turn', () => {
		openTable(white, { mode: 'casual' });
		const table = hallPayload().open[0];
		const game = joinTable(black, table.id).game!;
		const whiteSide = game.white_id === white.id ? white : black;
		const blackSide = whiteSide === white ? black : white;
		expect(playMove(blackSide, game.id, { from: 'e7', to: 'e5' }).error).toBeTruthy();
		expect(playMove(whiteSide, game.id, { from: 'e2', to: 'e4' }).error).toBeUndefined();
		expect(playMove(blackSide, game.id, { from: 'e7', to: 'e5' }).error).toBeUndefined();
	});

	it('reports the seat a viewer holds', () => {
		openTable(white, { mode: 'casual' });
		const table = hallPayload().open[0];
		const game = joinTable(black, table.id).game!;
		expect(gameView(game.id, white)?.your_color).toBe(game.white_id === white.id ? 'white' : 'black');
		expect(gameView(game.id, null)?.your_color).toBeNull();
	});
});
