/**
 * The shop exactly as reanime.cz serves it: every item, name, description,
 * price, rarity, season and claim count, captured by scripts/extract-shop.mjs
 * (raw payload in docs/reanime-notes/shop-extract.json). Art is the site's own
 * avatar decoration and profile effect files, mirrored into static/cosmetics.
 *
 * Regenerate with: RE_USER=... RE_PASS=... node scripts/extract-shop.mjs
 */

export interface CatalogItem {
	type: 'frame' | 'nameplate' | 'profile_effect' | 'boost';
	id: string;
	name: string;
	description: string;
	price: number;
	rarity?: 'common' | 'rare' | 'legendary' | 'mythic' | 'ultra_mythic';
	seasonId?: string;
	claims?: number;
	image: string | null;
}

export const UPSTREAM_CATALOG: CatalogItem[] = [
	{
		"type": "frame",
		"id": "aurora_ice_fox",
		"name": "Aurora Ice Fox",
		"description": "White fox ears and a tail tipped with aurora light.",
		"price": 100,
		"rarity": "mythic",
		"seasonId": "christmas-2026",
		"claims": 252,
		"image": "/cosmetics/aurora_ice_fox.avif"
	},
	{
		"type": "frame",
		"id": "aurora_icicles",
		"name": "Aurora Icicles",
		"description": "A ring of blue ice hung with icicles.",
		"price": 100,
		"rarity": "mythic",
		"seasonId": "christmas-2026",
		"claims": 107,
		"image": "/cosmetics/aurora_icicles.avif"
	},
	{
		"type": "frame",
		"id": "frost_seraph",
		"name": "Frost Seraph",
		"description": "A pair of wings whose feathers are blades of ice.",
		"price": 90,
		"rarity": "mythic",
		"seasonId": "christmas-2026",
		"claims": 97,
		"image": "/cosmetics/frost_seraph.avif"
	},
	{
		"type": "frame",
		"id": "marvel_rivals_s5_5",
		"name": "Marvel Rivals S5.5",
		"description": "A snowdrift, a decorated tree and presents, with a land shark dressed for the cold.",
		"price": 90,
		"rarity": "mythic",
		"seasonId": "christmas-2026",
		"claims": 27,
		"image": "/cosmetics/marvel_rivals_s5_5.avif"
	},
	{
		"type": "frame",
		"id": "lunar_wolf",
		"name": "Lunar Wolf",
		"description": "White wolf ears and a frost-blue tail.",
		"price": 90,
		"rarity": "mythic",
		"seasonId": "christmas-2026",
		"claims": 57,
		"image": "/cosmetics/lunar_wolf.avif"
	},
	{
		"type": "frame",
		"id": "dream_waves_blue",
		"name": "Dream Waves (Blue)",
		"description": "Curtains of blue light and stars, like the northern lights.",
		"price": 75,
		"rarity": "legendary",
		"seasonId": "christmas-2026",
		"claims": 58,
		"image": "/cosmetics/dream_waves_blue.avif"
	},
	{
		"type": "frame",
		"id": "dream_waves_white",
		"name": "Dream Waves (White)",
		"description": "Curtains of white light and stars, like falling frost.",
		"price": 75,
		"rarity": "legendary",
		"seasonId": "christmas-2026",
		"claims": 52,
		"image": "/cosmetics/dream_waves_white.avif"
	},
	{
		"type": "frame",
		"id": "dream_waves_green",
		"name": "Dream Waves (Green)",
		"description": "Curtains of green light and stars, like the northern lights.",
		"price": 75,
		"rarity": "legendary",
		"seasonId": "christmas-2026",
		"claims": 29,
		"image": "/cosmetics/dream_waves_green.avif"
	},
	{
		"type": "frame",
		"id": "snow_leopard",
		"name": "Snow Leopard",
		"description": "Snow leopard ears and a spotted tail.",
		"price": 75,
		"rarity": "legendary",
		"seasonId": "christmas-2026",
		"claims": 76,
		"image": "/cosmetics/snow_leopard.avif"
	},
	{
		"type": "frame",
		"id": "masters_santiago_dan",
		"name": "Masters Santiago Dan",
		"description": "A penguin in a knit hat, wrapped round you.",
		"price": 75,
		"rarity": "legendary",
		"seasonId": "christmas-2026",
		"claims": 20,
		"image": "/cosmetics/masters_santiago_dan.avif"
	},
	{
		"type": "frame",
		"id": "black_phone_2",
		"name": "Black Phone 2",
		"description": "A ring of rough frost with two horns.",
		"price": 65,
		"rarity": "legendary",
		"seasonId": "christmas-2026",
		"claims": 34,
		"image": "/cosmetics/black_phone_2.avif"
	},
	{
		"type": "frame",
		"id": "frosty_helmet",
		"name": "Frosty Helmet",
		"description": "A helmet and goggles crusted with frost.",
		"price": 65,
		"rarity": "legendary",
		"seasonId": "christmas-2026",
		"claims": 35,
		"image": "/cosmetics/frosty_helmet.avif"
	},
	{
		"type": "frame",
		"id": "electric_aura_icy",
		"name": "Electric Aura (Icy)",
		"description": "A thin ring of crackling pale light.",
		"price": 65,
		"rarity": "legendary",
		"seasonId": "christmas-2026",
		"claims": 60,
		"image": "/cosmetics/electric_aura_icy.avif"
	},
	{
		"type": "frame",
		"id": "ambient_ripples_arctic",
		"name": "Ambient Ripples (Arctic)",
		"description": "A soft ring of arctic blue that ripples outward.",
		"price": 50,
		"rarity": "rare",
		"seasonId": "christmas-2026",
		"claims": 67,
		"image": "/cosmetics/ambient_ripples_arctic.avif"
	},
	{
		"type": "frame",
		"id": "boss_bear_polar",
		"name": "Boss Bear (Polar)",
		"description": "Polar bear ears.",
		"price": 50,
		"rarity": "rare",
		"seasonId": "christmas-2026",
		"claims": 31,
		"image": "/cosmetics/boss_bear_polar.avif"
	},
	{
		"type": "frame",
		"id": "sleepy_seal",
		"name": "Sleepy Seal",
		"description": "A baby seal dozing on top of your picture.",
		"price": 50,
		"rarity": "rare",
		"seasonId": "christmas-2026",
		"claims": 20,
		"image": "/cosmetics/sleepy_seal.avif"
	},
	{
		"type": "nameplate",
		"id": "carbon",
		"name": "Carbon",
		"description": "Polished steel on a hard edge, with a lime glow under it.",
		"price": 25,
		"rarity": "common",
		"seasonId": "nameplates",
		"claims": 93,
		"image": null
	},
	{
		"type": "nameplate",
		"id": "dusk",
		"name": "Dusk",
		"description": "Sunset through the letters, the first stars out above.",
		"price": 25,
		"rarity": "common",
		"seasonId": "nameplates",
		"claims": 150,
		"image": null
	},
	{
		"type": "nameplate",
		"id": "washi",
		"name": "Washi",
		"description": "Warm cream ink, stamped with a red seal.",
		"price": 25,
		"rarity": "common",
		"seasonId": "nameplates",
		"claims": 93,
		"image": null
	},
	{
		"type": "nameplate",
		"id": "sakura",
		"name": "Sakura Drift",
		"description": "Blossom pink, and petals coming down behind the name.",
		"price": 50,
		"rarity": "rare",
		"seasonId": "nameplates",
		"claims": 366,
		"image": "/cosmetics/sakura.avif"
	},
	{
		"type": "nameplate",
		"id": "rainline",
		"name": "Rainline",
		"description": "A neon sign in the rain. The tube stutters now and then.",
		"price": 50,
		"rarity": "rare",
		"seasonId": "nameplates",
		"claims": 306,
		"image": null
	},
	{
		"type": "nameplate",
		"id": "tidal",
		"name": "Tidal",
		"description": "Sea glass, a swell rolling past under it and bubbles coming up.",
		"price": 50,
		"rarity": "rare",
		"seasonId": "nameplates",
		"claims": 82,
		"image": null
	},
	{
		"type": "nameplate",
		"id": "ember",
		"name": "Ember",
		"description": "Lit from below, on a bed of heat, throwing sparks.",
		"price": 100,
		"rarity": "legendary",
		"seasonId": "nameplates",
		"claims": 113,
		"image": null
	},
	{
		"type": "nameplate",
		"id": "circuit",
		"name": "Circuit",
		"description": "Phosphor green, a cursor that never stops blinking, bits coming loose.",
		"price": 100,
		"rarity": "legendary",
		"seasonId": "nameplates",
		"claims": 64,
		"image": null
	},
	{
		"type": "nameplate",
		"id": "moonlit",
		"name": "Moonlit",
		"description": "Moon-white, a crescent hooked on the last letter, stars that come and go.",
		"price": 100,
		"rarity": "legendary",
		"seasonId": "nameplates",
		"claims": 272,
		"image": null
	},
	{
		"type": "nameplate",
		"id": "aurora",
		"name": "Aurora",
		"description": "Pale letters with the lights hanging behind them, swaying.",
		"price": 125,
		"rarity": "mythic",
		"seasonId": "nameplates",
		"claims": 50,
		"image": "/cosmetics/aurora.avif"
	},
	{
		"type": "nameplate",
		"id": "crimson",
		"name": "Crimson Slash",
		"description": "One stroke of red ink, the name written over it in white.",
		"price": 125,
		"rarity": "mythic",
		"seasonId": "nameplates",
		"claims": 200,
		"image": null
	},
	{
		"type": "nameplate",
		"id": "selenite",
		"name": "Selenite",
		"description": "Rose gold, a cut stone hooked on the last letter, light all round it.",
		"price": 150,
		"rarity": "mythic",
		"seasonId": "nameplates",
		"claims": 103,
		"image": null
	},
	{
		"type": "nameplate",
		"id": "matcha",
		"name": "Matcha",
		"description": "Cream to tea green, with a leaf tucked on the last letter.",
		"price": 25,
		"rarity": "common",
		"seasonId": "nameplates",
		"claims": 73,
		"image": null
	},
	{
		"type": "nameplate",
		"id": "peach",
		"name": "Peach",
		"description": "Soft peach and coral, a blush behind it and a small heart on the shoulder.",
		"price": 25,
		"rarity": "common",
		"seasonId": "nameplates",
		"claims": 68,
		"image": null
	},
	{
		"type": "nameplate",
		"id": "firefly",
		"name": "Firefly",
		"description": "Lantern yellow over a dark meadow, fireflies wandering round the name.",
		"price": 50,
		"rarity": "rare",
		"seasonId": "nameplates",
		"claims": 39,
		"image": null
	},
	{
		"type": "nameplate",
		"id": "snowfall",
		"name": "First Snow",
		"description": "Ice-white letters, a cold glow under them and snow coming down behind.",
		"price": 50,
		"rarity": "rare",
		"seasonId": "nameplates",
		"claims": 186,
		"image": "/cosmetics/snowfall.avif"
	},
	{
		"type": "nameplate",
		"id": "momiji",
		"name": "Momiji",
		"description": "Gold to maple red, and autumn leaves coming down behind the name.",
		"price": 50,
		"rarity": "rare",
		"seasonId": "nameplates",
		"claims": 96,
		"image": null
	},
	{
		"type": "nameplate",
		"id": "bubblegum",
		"name": "Bubblegum",
		"description": "Cotton candy, pink to lilac to sky, little hearts floating up.",
		"price": 50,
		"rarity": "rare",
		"seasonId": "nameplates",
		"claims": 107,
		"image": null
	},
	{
		"type": "nameplate",
		"id": "matsuri",
		"name": "Matsuri",
		"description": "Festival gold, a paper lantern swaying at each end and sparks lifting.",
		"price": 175,
		"rarity": "mythic",
		"seasonId": "nameplates",
		"claims": 33,
		"image": null
	},
	{
		"type": "nameplate",
		"id": "seraph",
		"name": "Seraph",
		"description": "White gold, a halo floating over the name and feathers drifting down.",
		"price": 175,
		"rarity": "mythic",
		"seasonId": "nameplates",
		"claims": 107,
		"image": null
	},
	{
		"type": "nameplate",
		"id": "starfall",
		"name": "Starfall",
		"description": "Night-sky blue in a field of stars, and now and then a comet crossing.",
		"price": 175,
		"rarity": "mythic",
		"seasonId": "nameplates",
		"claims": 75,
		"image": null
	},
	{
		"type": "nameplate",
		"id": "royal",
		"name": "Royal",
		"description": "Polished gold, a crown set crooked on the first letter, and glints.",
		"price": 100,
		"rarity": "legendary",
		"seasonId": "nameplates",
		"claims": 215,
		"image": null
	},
	{
		"type": "nameplate",
		"id": "raijin",
		"name": "Raijin",
		"description": "Electric white to violet over a storm, a bolt on the last letter that strikes twice.",
		"price": 200,
		"rarity": "mythic",
		"seasonId": "nameplates",
		"claims": 56,
		"image": null
	},
	{
		"type": "nameplate",
		"id": "nebula",
		"name": "Nebula",
		"description": "Violet and indigo rolling through, a cloud of gas, a ringed planet, stars.",
		"price": 200,
		"rarity": "mythic",
		"seasonId": "nameplates",
		"claims": 77,
		"image": null
	},
	{
		"type": "nameplate",
		"id": "kochou",
		"name": "Kochou",
		"description": "Lilac letters, and two butterflies flitting round the name.",
		"price": 200,
		"rarity": "mythic",
		"seasonId": "nameplates",
		"claims": 45,
		"image": null
	},
	{
		"type": "profile_effect",
		"id": "sakura",
		"name": "Sakura Storm",
		"description": "A gust of petals crosses the banner and a ring of them circles the avatar.",
		"price": 125,
		"rarity": "legendary",
		"seasonId": "profile-effects",
		"claims": 135,
		"image": "/cosmetics/sakura.avif"
	},
	{
		"type": "profile_effect",
		"id": "starfall",
		"name": "Starfall",
		"description": "A meteor shower crosses the banner and the last one hits the avatar.",
		"price": 125,
		"rarity": "legendary",
		"seasonId": "profile-effects",
		"claims": 102,
		"image": null
	},
	{
		"type": "profile_effect",
		"id": "kochou",
		"name": "Kochou",
		"description": "Glowing butterflies burst from the avatar and stream across the banner.",
		"price": 125,
		"rarity": "legendary",
		"seasonId": "profile-effects",
		"claims": 59,
		"image": null
	},
	{
		"type": "profile_effect",
		"id": "koi",
		"name": "Koi",
		"description": "Two koi leap across the banner, then circle the avatar.",
		"price": 125,
		"rarity": "legendary",
		"seasonId": "profile-effects",
		"claims": 36,
		"image": null
	},
	{
		"type": "profile_effect",
		"id": "kurage",
		"name": "Kurage",
		"description": "A bloom of glowing jellyfish rises through the banner.",
		"price": 125,
		"rarity": "legendary",
		"seasonId": "profile-effects",
		"claims": 14,
		"image": null
	},
	{
		"type": "profile_effect",
		"id": "cinder",
		"name": "Cinder",
		"description": "A burning edge crosses the banner and leaves it smouldering.",
		"price": 125,
		"rarity": "legendary",
		"seasonId": "profile-effects",
		"claims": 12,
		"image": null
	},
	{
		"type": "profile_effect",
		"id": "raijin",
		"name": "Raijin",
		"description": "Lightning walks down the banner and strikes the avatar.",
		"price": 150,
		"rarity": "mythic",
		"seasonId": "profile-effects",
		"claims": 43,
		"image": null
	},
	{
		"type": "profile_effect",
		"id": "crimson",
		"name": "Crimson Slash",
		"description": "Three blade cuts cross the banner and an X lands on the avatar.",
		"price": 150,
		"rarity": "mythic",
		"seasonId": "profile-effects",
		"claims": 98,
		"image": null
	},
	{
		"type": "profile_effect",
		"id": "hanabi",
		"name": "Hanabi",
		"description": "Fireworks burst over the banner, with a gold one behind the avatar.",
		"price": 150,
		"rarity": "mythic",
		"seasonId": "profile-effects",
		"claims": 21,
		"image": null
	},
	{
		"type": "profile_effect",
		"id": "frost",
		"name": "Frostbite",
		"description": "The banner freezes over, cracks and shatters. Snow keeps falling.",
		"price": 150,
		"rarity": "mythic",
		"seasonId": "profile-effects",
		"claims": 81,
		"image": null
	},
	{
		"type": "profile_effect",
		"id": "arcana",
		"name": "Arcana",
		"description": "Cards fly across the banner and a hand fans out behind the avatar.",
		"price": 150,
		"rarity": "mythic",
		"seasonId": "profile-effects",
		"claims": 32,
		"image": null
	},
	{
		"type": "profile_effect",
		"id": "kitsune",
		"name": "Kitsune",
		"description": "Nine tails unfurl behind the avatar and foxfire lights the banner.",
		"price": 150,
		"rarity": "mythic",
		"seasonId": "profile-effects",
		"claims": 10,
		"image": "/cosmetics/kitsune.avif"
	},
	{
		"type": "profile_effect",
		"id": "oni",
		"name": "Oni",
		"description": "Claws rake the banner, eyes open in the dark, and horns grow on the avatar.",
		"price": 150,
		"rarity": "mythic",
		"seasonId": "profile-effects",
		"claims": 20,
		"image": null
	},
	{
		"type": "profile_effect",
		"id": "onmyo",
		"name": "Onmyo",
		"description": "A white comet and a black one collide, then chase each other round the avatar.",
		"price": 150,
		"rarity": "mythic",
		"seasonId": "profile-effects",
		"claims": 145,
		"image": null
	},
	{
		"type": "profile_effect",
		"id": "seraph",
		"name": "Seraph",
		"description": "Wings of light unfold behind the avatar under a halo.",
		"price": 175,
		"rarity": "mythic",
		"seasonId": "profile-effects",
		"claims": 113,
		"image": null
	},
	{
		"type": "profile_effect",
		"id": "rift",
		"name": "Rift",
		"description": "The banner cracks open on a void, and something looks out.",
		"price": 175,
		"rarity": "mythic",
		"seasonId": "profile-effects",
		"claims": 50,
		"image": null
	},
	{
		"type": "profile_effect",
		"id": "coronation",
		"name": "Coronation",
		"description": "Gold rains down, a laurel wreath grows, and a crown drops onto the avatar.",
		"price": 175,
		"rarity": "mythic",
		"seasonId": "profile-effects",
		"claims": 62,
		"image": null
	},
	{
		"type": "profile_effect",
		"id": "phoenix",
		"name": "Phoenix",
		"description": "A blue firebird keeps crossing the banner on beating wings.",
		"price": 175,
		"rarity": "mythic",
		"seasonId": "profile-effects",
		"claims": 19,
		"image": "/cosmetics/phoenix.avif"
	},
	{
		"type": "profile_effect",
		"id": "limit",
		"name": "Limit Break",
		"description": "Chains shatter across the banner and a golden aura roars up.",
		"price": 175,
		"rarity": "mythic",
		"seasonId": "profile-effects",
		"claims": 41,
		"image": null
	},
	{
		"type": "profile_effect",
		"id": "tenbatsu",
		"name": "Tenbatsu",
		"description": "Pillars of light strike down across the banner and onto the avatar.",
		"price": 175,
		"rarity": "mythic",
		"seasonId": "profile-effects",
		"claims": 17,
		"image": null
	},
	{
		"type": "profile_effect",
		"id": "eclipse",
		"name": "Eclipse",
		"description": "The avatar becomes a black sun with a blazing corona.",
		"price": 175,
		"rarity": "mythic",
		"seasonId": "profile-effects",
		"claims": 41,
		"image": null
	},
	{
		"type": "profile_effect",
		"id": "ryu",
		"name": "Ryu",
		"description": "A fire dragon swims the banner and rings the avatar in flame.",
		"price": 200,
		"rarity": "mythic",
		"seasonId": "profile-effects",
		"claims": 40,
		"image": "/cosmetics/ryu.avif"
	},
	{
		"type": "profile_effect",
		"id": "supernova",
		"name": "Supernova",
		"description": "Light is pulled into the avatar, then it blows.",
		"price": 200,
		"rarity": "mythic",
		"seasonId": "profile-effects",
		"claims": 71,
		"image": null
	},
	{
		"type": "profile_effect",
		"id": "singularity",
		"name": "Singularity",
		"description": "The avatar collapses into a black hole ringed with light.",
		"price": 200,
		"rarity": "mythic",
		"seasonId": "profile-effects",
		"claims": 85,
		"image": null
	},
	{
		"type": "boost",
		"id": "streak_restore",
		"name": "Streak restore",
		"description": "Brings back a daily streak you lost in the last 2 days, as if you never missed a day.",
		"price": 350,
		"claims": 59,
		"image": null
	}
];
