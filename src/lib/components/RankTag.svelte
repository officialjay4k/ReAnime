<script lang="ts">
	import { TIERS, tierForLevel, type TierId } from '$lib/tier';

	interface Props {
		level: number;
		size?: 'xs' | 'sm' | 'md';
		/** Draw the tier name after the ring. */
		name?: boolean;
		still?: boolean;
		seed?: string;
		class?: string;
	}

	let {
		level = 1,
		size = 'sm',
		name = true,
		still = false,
		seed = '',
		class: extra = ''
	}: Props = $props();

	/** Orbit particles per tier, exactly the reference's own tilt/at/colour list. */
	const DOTS: Partial<Record<TierId, { tilt: number; at: number; color: string }[]>> = {
		bronze: [{ tilt: -18, at: 0, color: '#f97316' }],
		silver: [
			{ tilt: -18, at: 0, color: '#06b6d4' },
			{ tilt: -18, at: 180, color: '#a0e3ef' }
		],
		platinum: [{ tilt: 22, at: 0, color: '#ffffff' }],
		emerald: [
			{ tilt: 22, at: 0, color: '#ffffff' },
			{ tilt: 22, at: 180, color: '#a4e4cf' }
		],
		ruby: [{ tilt: 0, at: 0, color: '#ffffff' }],
		diamond: [
			{ tilt: 0, at: 0, color: '#ffffff' },
			{ tilt: 0, at: 180, color: '#f1b9f9' }
		]
	};

	/**
	 * The ring art is the reference's own per-tier SVG: a stroked circle at Basic
	 * (the green dot), then ellipse arcs, gloss and an inner disc from Bronze up.
	 */
	const ART: Record<string, string> = {
		basic:
			'<circle cx="15" cy="12" r="6.6" fill="none" stroke="#a3e635" stroke-opacity=".5" stroke-width="1.2"/>',
		bronze:
			'<defs><linearGradient id="rto-bronze" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fdcaa6"/><stop offset=".42" stop-color="#f97316"/><stop offset="1" stop-color="#7c3a0b"/></linearGradient></defs><ellipse cx="15" cy="12" rx="13.8" ry="4.14" transform="rotate(-18 15 12)" fill="none" stroke="#f97316" stroke-opacity=".3" stroke-width=".5"/><circle cx="15" cy="12" r="7.2" fill="url(#rto-bronze)"/><circle cx="15" cy="12" r="6.1" fill="#3b2010" stroke="#fdcaa6" stroke-opacity=".4" stroke-width=".5"/><path d="M9.6 8.6A6.6 6.6 0 0 1 14 5.5" stroke="#fff" stroke-opacity=".6" stroke-width=".8" fill="none" stroke-linecap="round"/>',
		silver:
			'<defs><linearGradient id="rto-silver" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a0e3ef"/><stop offset=".42" stop-color="#06b6d4"/><stop offset="1" stop-color="#035b6a"/></linearGradient></defs><ellipse cx="15" cy="12" rx="13.8" ry="4.14" transform="rotate(-18 15 12)" fill="none" stroke="#06b6d4" stroke-opacity=".3" stroke-width=".5"/><circle cx="15" cy="12" r="7.2" fill="url(#rto-silver)"/><circle cx="15" cy="12" r="6.1" fill="#0a2d36" stroke="#a0e3ef" stroke-opacity=".4" stroke-width=".5"/><path d="M9.6 8.6A6.6 6.6 0 0 1 14 5.5" stroke="#fff" stroke-opacity=".6" stroke-width=".8" fill="none" stroke-linecap="round"/>',
		gold: '<defs><linearGradient id="rto-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7e2a1"/><stop offset=".42" stop-color="#eab308"/><stop offset="1" stop-color="#755a04"/></linearGradient></defs><path transform="rotate(-20 15 12)" d="M1.6 12a13.4 3.7 0 0 1 26.8 0" fill="none" stroke="#f7e2a1" stroke-width="1.1" stroke-opacity=".5"/><circle cx="15" cy="12" r="7.2" fill="url(#rto-gold)"/><circle cx="15" cy="12" r="6.1" fill="#382d0e" stroke="#f7e2a1" stroke-opacity=".4" stroke-width=".5"/><path d="M9.6 8.6A6.6 6.6 0 0 1 14 5.5" stroke="#fff" stroke-opacity=".6" stroke-width=".8" fill="none" stroke-linecap="round"/><path transform="rotate(-20 15 12)" d="M1.6 12a13.4 3.7 0 0 0 26.8 0" fill="none" stroke="#f7e2a1" stroke-width="1.1"/>',
		platinum:
			'<defs><linearGradient id="rto-platinum" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a6e4dd"/><stop offset=".42" stop-color="#14b8a6"/><stop offset="1" stop-color="#0a5c53"/></linearGradient></defs><path transform="rotate(-20 15 12)" d="M1.6 12a13.4 3.7 0 0 1 26.8 0" fill="none" stroke="#a6e4dd" stroke-width="1.1" stroke-opacity=".5"/><circle cx="15" cy="12" r="7.2" fill="url(#rto-platinum)"/><circle cx="15" cy="12" r="6.1" fill="#0d2e2d" stroke="#a6e4dd" stroke-opacity=".4" stroke-width=".5"/><path d="M9.6 8.6A6.6 6.6 0 0 1 14 5.5" stroke="#fff" stroke-opacity=".6" stroke-width=".8" fill="none" stroke-linecap="round"/><path transform="rotate(-20 15 12)" d="M1.6 12a13.4 3.7 0 0 0 26.8 0" fill="none" stroke="#a6e4dd" stroke-width="1.1"/>',
		emerald:
			'<defs><linearGradient id="rto-emerald" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a4e4cf"/><stop offset=".42" stop-color="#10b981"/><stop offset="1" stop-color="#085c40"/></linearGradient></defs><path transform="rotate(-20 15 12)" d="M1.6 12a13.4 3.7 0 0 1 26.8 0" fill="none" stroke="#a4e4cf" stroke-width="1.1" stroke-opacity=".5"/><circle cx="15" cy="12" r="7.2" fill="url(#rto-emerald)"/><circle cx="15" cy="12" r="6.1" fill="#0c2e26" stroke="#a4e4cf" stroke-opacity=".4" stroke-width=".5"/><path d="M9.6 8.6A6.6 6.6 0 0 1 14 5.5" stroke="#fff" stroke-opacity=".6" stroke-width=".8" fill="none" stroke-linecap="round"/><path transform="rotate(-20 15 12)" d="M1.6 12a13.4 3.7 0 0 0 26.8 0" fill="none" stroke="#a4e4cf" stroke-width="1.1"/>',
		ruby: '<defs><linearGradient id="rto-ruby" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f9b8b8"/><stop offset=".42" stop-color="#ef4444"/><stop offset="1" stop-color="#782222"/></linearGradient></defs><path transform="rotate(-24 15 12)" d="M1.6 12a13.4 3.7 0 0 1 26.8 0" fill="none" stroke="#f9b8b8" stroke-width="1.1" stroke-opacity=".5"/><path transform="rotate(24 15 12)" d="M1.6 12a13.4 3.7 0 0 1 26.8 0" fill="none" stroke="#f9b8b8" stroke-width="1.1" stroke-opacity=".5"/><circle cx="15" cy="12" r="7.2" fill="url(#rto-ruby)"/><circle cx="15" cy="12" r="6.1" fill="#39161a" stroke="#f9b8b8" stroke-opacity=".4" stroke-width=".5"/><path d="M9.6 8.6A6.6 6.6 0 0 1 14 5.5" stroke="#fff" stroke-opacity=".6" stroke-width=".8" fill="none" stroke-linecap="round"/><path transform="rotate(-24 15 12)" d="M1.6 12a13.4 3.7 0 0 0 26.8 0" fill="none" stroke="#f9b8b8" stroke-width="1.1"/><path transform="rotate(24 15 12)" d="M1.6 12a13.4 3.7 0 0 0 26.8 0" fill="none" stroke="#f9b8b8" stroke-width="1.1"/>',
		diamond:
			'<defs><linearGradient id="rto-diamond" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1b9f9"/><stop offset=".42" stop-color="#d946ef"/><stop offset="1" stop-color="#6c2378"/></linearGradient></defs><path transform="rotate(-24 15 12)" d="M1.6 12a13.4 3.7 0 0 1 26.8 0" fill="none" stroke="#f1b9f9" stroke-width="1.1" stroke-opacity=".5"/><path transform="rotate(24 15 12)" d="M1.6 12a13.4 3.7 0 0 1 26.8 0" fill="none" stroke="#f1b9f9" stroke-width="1.1" stroke-opacity=".5"/><circle cx="15" cy="12" r="7.2" fill="url(#rto-diamond)"/><circle cx="15" cy="12" r="6.1" fill="#34173c" stroke="#f1b9f9" stroke-opacity=".4" stroke-width=".5"/><path d="M9.6 8.6A6.6 6.6 0 0 1 14 5.5" stroke="#fff" stroke-opacity=".6" stroke-width=".8" fill="none" stroke-linecap="round"/><path transform="rotate(-24 15 12)" d="M1.6 12a13.4 3.7 0 0 0 26.8 0" fill="none" stroke="#f1b9f9" stroke-width="1.1"/><path transform="rotate(24 15 12)" d="M1.6 12a13.4 3.7 0 0 0 26.8 0" fill="none" stroke="#f1b9f9" stroke-width="1.1"/>',
		radiant:
			'<defs><radialGradient id="rto-ggl" cx=".5" cy=".5" r=".5"><stop offset=".6" stop-color="#fbbf24" stop-opacity=".6"/><stop offset="1" stop-color="#fbbf24" stop-opacity="0"/></radialGradient><linearGradient id="rto-radiant" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fde68a"/><stop offset=".45" stop-color="#f472b6"/><stop offset="1" stop-color="#38bdf8"/></linearGradient></defs><circle cx="15" cy="12" r="9.6" fill="url(#rto-ggl)"/><circle cx="15" cy="12" r="7.4" fill="url(#rto-radiant)"/><circle cx="15" cy="12" r="6.1" fill="#15101c" stroke="#fff" stroke-opacity=".5" stroke-width=".5"/><path d="M9.6 8.6A6.6 6.6 0 0 1 14 5.5" stroke="#fff" stroke-opacity=".75" stroke-width=".8" fill="none" stroke-linecap="round"/>',
		eternal:
			'<defs><linearGradient id="rto-eternal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f5f9ff"/><stop offset=".42" stop-color="#93c5fd"/><stop offset="1" stop-color="#4338ca"/></linearGradient></defs><circle cx="15" cy="12" r="7.2" fill="url(#rto-eternal)"/><circle cx="15" cy="12" r="6.1" fill="#0b1224" stroke="#dbeafe" stroke-opacity=".45" stroke-width=".5"/><path d="M9.6 8.6A6.6 6.6 0 0 1 14 5.5" stroke="#fff" stroke-opacity=".7" stroke-width=".8" fill="none" stroke-linecap="round"/>'
	};

	/** The halo Radiant adds behind its ring. */
	const GX = '<defs><radialGradient id="rto-ga1" gradientUnits="userSpaceOnUse" cx="15" cy="15" r="14"><stop offset=".25" stop-color="#fff"/><stop offset=".5" stop-color="#f472b6"/><stop offset="1" stop-color="#38bdf8"/></radialGradient><radialGradient id="rto-ga2" gradientUnits="userSpaceOnUse" cx="15" cy="15" r="14"><stop offset=".25" stop-color="#fff"/><stop offset=".5" stop-color="#fbbf24"/><stop offset="1" stop-color="#f472b6"/></radialGradient><radialGradient id="rto-ghz" gradientUnits="userSpaceOnUse" cx="15" cy="15" r="13.5"><stop offset=".2" stop-color="#c084fc" stop-opacity=".5"/><stop offset="1" stop-color="#38bdf8" stop-opacity="0"/></radialGradient></defs><circle cx="15" cy="15" r="13.5" fill="url(#rto-ghz)"/><path d="M19.15 10.06L20.4 10.71L21.47 11.71L22.34 12.98L22.93 14.47L23.19 16.11L23.1 17.83L22.64 19.55L21.79 21.18L20.59 22.66L19.07 23.88L17.28 24.8L15.28 25.33L13.16 25.45L11 25.13L8.91 24.35L6.98 23.13L5.3 21.51L3.95 19.53L3.02 17.28L2.56 14.83L2.61 12.3L3.18 9.77L4.27 7.38L5.86 5.23L7.89 3.42L10.3 2.08L10.4 2.36L8.23 3.97L6.47 5.88L5.19 8.03L4.39 10.31L4.1 12.62L4.28 14.86L4.9 16.92L5.89 18.74L7.18 20.24L8.69 21.39L10.34 22.16L12.02 22.54L13.67 22.56L15.19 22.23L16.54 21.62L17.65 20.78L18.49 19.77L19.04 18.67L19.3 17.56L19.3 16.5L19.05 15.55L18.61 14.76L18.03 14.17L17.36 13.8L16.67 13.67L16 13.81z" fill="url(#rto-ga1)"/><path d="M10.85 19.94L9.6 19.29L8.53 18.29L7.66 17.02L7.07 15.53L6.81 13.89L6.9 12.17L7.36 10.45L8.21 8.82L9.41 7.34L10.93 6.12L12.72 5.2L14.72 4.67L16.84 4.55L19 4.87L21.09 5.65L23.02 6.87L24.7 8.49L26.05 10.47L26.98 12.72L27.44 15.17L27.39 17.7L26.82 20.23L25.73 22.62L24.14 24.77L22.11 26.58L19.7 27.92L19.6 27.64L21.77 26.03L23.53 24.12L24.81 21.97L25.61 19.69L25.9 17.38L25.72 15.14L25.1 13.08L24.11 11.26L22.82 9.76L21.31 8.61L19.66 7.84L17.98 7.46L16.33 7.44L14.81 7.77L13.46 8.38L12.35 9.22L11.51 10.23L10.96 11.33L10.7 12.44L10.7 13.5L10.95 14.45L11.39 15.24L11.97 15.83L12.64 16.2L13.33 16.33L14 16.19z" fill="url(#rto-ga2)"/><path d="M19.79 19.02L19.35 19.98L18.7 20.85L17.87 21.61L16.89 22.24L15.78 22.72L14.57 23.01L13.29 23.1L11.97 22.98L10.66 22.63L9.39 22.07L8.19 21.29L7.1 20.3L6.17 19.12L5.41 17.78L4.87 16.3L4.56 14.72L4.51 13.08L4.71 11.41L5.19 9.77L5.94 8.19L6.94 6.72L8.19 5.41L9.65 4.29L11.3 3.4L13.1 2.77L15 2.45L15 2.75L13.17 3.23L11.48 3.95L9.96 4.91L8.65 6.06L7.56 7.36L6.72 8.78L6.14 10.27L5.81 11.79L5.73 13.3L5.89 14.76L6.26 16.12L6.84 17.36L7.58 18.46L8.46 19.38L9.45 20.12L10.5 20.67L11.58 21.01L12.66 21.16L13.71 21.13L14.68 20.93L15.56 20.57L16.33 20.09L16.96 19.51L17.43 18.85L17.75 18.15L17.87 17.41z" fill="#c084fc" fill-opacity=".7"/><path d="M10.21 10.98L10.65 10.02L11.3 9.15L12.13 8.39L13.11 7.76L14.22 7.28L15.43 6.99L16.71 6.9L18.03 7.02L19.34 7.37L20.61 7.93L21.81 8.71L22.9 9.7L23.83 10.88L24.59 12.22L25.13 13.7L25.44 15.28L25.49 16.92L25.29 18.59L24.81 20.23L24.06 21.81L23.06 23.28L21.81 24.59L20.35 25.71L18.7 26.6L16.9 27.23L15 27.55L15 27.25L16.83 26.77L18.52 26.05L20.04 25.09L21.35 23.94L22.44 22.64L23.28 21.22L23.86 19.73L24.19 18.21L24.27 16.7L24.11 15.24L23.74 13.88L23.16 12.64L22.42 11.54L21.54 10.62L20.55 9.88L19.5 9.33L18.42 8.99L17.34 8.84L16.29 8.87L15.32 9.07L14.44 9.43L13.67 9.91L13.04 10.49L12.57 11.15L12.25 11.85L12.13 12.59z" fill="#a3e635" fill-opacity=".55"/><circle cx="13.41" cy="24.01" r="0.6" fill="#fff"/><circle cx="6.01" cy="20.62" r="0.55" fill="#fff"/><circle cx="3.33" cy="12.94" r="0.51" fill="#fff"/><circle cx="6.48" cy="5.19" r="0.47" fill="#fff"/><circle cx="19.06" cy="6.29" r="0.58" fill="#fff"/><circle cx="25.81" cy="12.3" r="0.53" fill="#fff"/><circle cx="25.41" cy="22.02" r="0.49" fill="#fff"/>\';var M1=u(\'<span aria-hidden="true"><canvas class="c-1htmi61"></canvas></span><span class="rt-lv c-1htmi61"> </span>\',1),G1=u(\'<span class="rt-gx c-1htmi61" aria-hidden="true"><svg viewBox="0 0 30 30" class="c-1htmi61"></svg></span>\'),z1=u(\'<span class="rt-o c-1htmi61" aria-hidden="true"><b class="c-1htmi61"></b></span>\'),A1=u(\'<!><svg viewBox="0 0 30 24" aria-hidden="true" class="c-1htmi61"></svg><span class="rt-lv c-1htmi61"> </span><!>\',1),U1=u(\'<span class="rt-n c-1htmi61"> </span>\'),O1=u(\'<span><span class="rt-w c-1htmi61"><!></span><!></span>\');function q1(b,f){h1(f,!0);let A=w(f,"level",3,1),B=w(f,"size",3,"sm"),o1=w(f,"name",3,!0),U=w(f,"still",3,!1),r1=w(f,"seed",3,"");const m=L(()=>Math.max(1,Math.floor(Number(A())||1))),a=L(()=>x1(t(m))),C=L(()=>w1[t(a).id]??[]),F=L(()=>t(a).id==="radiant"),O=L(()=>t(a).id==="eternal"),N=L(()=>!U()&&(t(C).length>0||t(F)||t(O))),j=L(()=>t(a).id==="basic"?`Level ${t(m)}`:`${t(a).label} rank · Level ${t(m)}`),P=100,e1=L(()=>{let o=t(m);for(const r of String(r1()??""))o=o*31+r.charCodeAt(0)>>>0;return o%120*P}),a1=1.15;function H(o){const r=o*Math.PI/180;return{x:+(a1*Math.sin(r)).toFixed(3),y:+(-.345*Math.cos(r)).toFixed(3)}}let _=z(!1),M=z(null);X(()=>{t(_)&&t(N)&&t(M)&&v1(t(M),P)});let G=z(null),S=z(!1);X(()=>{if(!t(O)||!t(G)||!(U()||t(_)))return;const o=t(G),r=U();let e=null,p=!1;y1(()=>import("./DUcUL47J.js"),[],import.meta.url).then(n=>{p||(e=n.eternalLive(o,r),x(S,e!==null))});const c=()=>x(S,!1);return o.addEventListener("eternal-lost",c),()=>{p=!0,e?.(),o.removeEventListener("eternal-lost",c)}});var l=O1();let W;var E=d(l),s1=d(E);{var l1=o=>{var r=M1(),e=q(r);let p;var c=d(e);Y(c,D=>x(G,D),()=>t(G)),s(e);var n=v(e),R=d(n,!0);s(n),g(()=>{p=Q(e,1,"rt-bh c-1htmi61",null,p,{"rt-live":t(S)}),I(R,t(m))}),y(o,r)},i1=o=>{var r=A1(),e=q(r);{var p=k=>{var i=G1(),h=d(i);J(h,()=>_1,!0),s(h),s(i),y(k,i)};T(e,k=>{t(F)&&k(p)})}var c=v(e);J(c,()=>Z[t(a).id]??Z.basic,!0),s(c);var n=v(c),R=d(n,!0);s(n);var D=v(n);u1(D,17,()=>t(C),k=>k.at,(k,i)=>{var h=z1(),n1=d(h);s(h),g((d1,L1,p1)=>{V(h,`--tilt: ${t(i).tilt??""}deg;`),V(n1,`background: ${t(i).color??""}; --x: ${d1??""}em; --y: ${L1??""}em; --ph: -${p1??""}ms;`)},[()=>H(t(i).at).x,()=>H(t(i).at).y,()=>Math.round(t(i).at/360*120)*P]),y(k,h)}),g(()=>I(R,t(m))),y(o,r)};T(s1,o=>{t(O)?o(l1):o(i1,-1)})}s(E);var f1=v(E);{var c1=o=>{var r=U1(),e=d(r,!0);s(r),g(()=>I(e,t(a).label)),y(o,r)};T(f1,o=>{o1()&&t(a).id!=="basic"&&o(c1)})}s(l),Y(l,o=>x(M,o),()=>t(M)),b1(l,(o,r)=>g1?.(o,r),()=>t(N)?o=>x(_,o,!0):null),g(()=>{W=Q(l,1,`rt rt-${t(a).id??""}`,"c-1htmi61",W,{"rt-xs":B()==="xs","rt-md":B()==="md","rt-on":t(_)}),V(l,`--rt-c: ${t(a).colorHex??""}; --rt-d: -${t(e1)??""}ms;`),K(l,"title",t(j)),K(l,"aria-label",t(j))}),y(b,l),m1()}export{q1 as R,X1 as c,$ as m,W1 as o};';

	const lv = $derived(Math.max(1, Math.floor(Number(level) || 1)));
	const tier = $derived(tierForLevel(lv));
	const dots = $derived(DOTS[tier.id] ?? []);
	const radiant = $derived(tier.id === 'radiant');
	const eternal = $derived(tier.id === 'eternal');
	const moving = $derived(!still && (dots.length > 0 || radiant));

	/** Stagger the orbit by level and name so two members of one rank never spin in lockstep. */
	const delay = $derived.by(() => {
		let h = lv;
		for (const ch of String(seed ?? '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
		return (h % 120) * 100;
	});

	/** Reference orbit radius: 1.15em across, 0.345em up and down. */
	const gx = $derived(radiant ? GX : '');
	const at = (deg: number) => {
		const r = (deg * Math.PI) / 180;
		return { x: +(1.15 * Math.sin(r)).toFixed(3), y: +(-0.345 * Math.cos(r)).toFixed(3) };
	};
	const label = $derived(tier.id === 'basic' ? `Level ${lv}` : `${tier.label} rank · Level ${lv}`);
</script>

<span
	class="rt rt-{tier.id} {size === 'xs' ? 'rt-xs' : size === 'md' ? 'rt-md' : ''} {moving
		? 'rt-on'
		: ''} {extra}"
	style={`--rt-c: ${tier.colorHex}; --rt-d: -${delay}ms;`}
	title={label}
	aria-label={label}
>
	<span class="rt-w">
		{#if radiant}
			<span class="rt-gx" aria-hidden="true"><svg viewBox="0 0 30 30">{@html gx}</svg></span>
		{:else if eternal}
			<span class="rt-bh" aria-hidden="true"></span>
		{/if}
		{#if !eternal}<svg viewBox="0 0 30 24" aria-hidden="true">{@html ART[tier.id]}</svg>{/if}
		<span class="rt-lv">{lv}</span>
		{#each dots as d, i (d.color + i)}
			{@const pos = at(d.at)}
			<span class="rt-o" aria-hidden="true" style={`--tilt: ${d.tilt}deg;`}>
				<b
					style={`background: ${d.color}; --x: ${pos.x}em; --y: ${pos.y}em; --ph: -${i * 6000}ms;`}
				></b>
			</span>
		{/each}
	</span>
	{#if name}<span class="rt-n">{tier.label}</span>{/if}
</span>

<style>
	.rt{display:inline-flex;flex:none;align-items:center;gap:.5em;font-size:10px;font-weight:900;line-height:1;white-space:nowrap;color:var(--rt-c);-webkit-user-select:none;user-select:none;vertical-align:middle;align-self:center}
	.rt-xs{font-size:9px}
	.rt-md{font-size:11px}
	.rt-w{position:relative;flex:none;width:1.7em;height:2em}
	.rt-w>svg{position:absolute;top:0;left:50%;width:2.5em;height:100%;margin-left:-1.25em;overflow:visible}
	.rt-lv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-size:.86em;font-variant-numeric:tabular-nums;color:#fff;text-shadow:0 0 2px #000,0 1px 1px rgb(0 0 0 / .85)}
	.rt-eternal .rt-w{width:3.9em}
	.rt-bh{position:absolute;left:50%;top:50%;width:4.2em;height:2.52em;margin:-1.26em 0 0 -2.1em;background:url(../../../ranks/eternal-poster.webp) 0 0 / 100% 100% no-repeat;pointer-events:none}
	.rt-eternal .rt-lv{font-size:.76em;letter-spacing:-.03em;font-variant-numeric:normal;color:#f5f9ff;text-shadow:0 0 .08em #000,0 0 .14em #000,0 0 .22em #000,0 0 .34em #000,0 0 .5em rgb(0 0 0 / .85)}
	.rt-basic .rt-lv{color:color-mix(in oklch,var(--rt-c) 78%,#71717a);text-shadow:none}
	.rt-n{font-size:.9em;letter-spacing:.07em;text-transform:uppercase}
	.rt-o{position:absolute;left:50%;top:50%;width:0;height:0;transform:rotate(var(--tilt));pointer-events:none}
	.rt-o b{position:absolute;left:-.17em;top:-.17em;width:.34em;height:.34em;border-radius:50%;box-shadow:0 0 .2em #0009;transform:translate3d(var(--x),var(--y),0)}
	.rt-gx{position:absolute;left:50%;top:50%;width:2.6em;height:2.6em;margin:-1.3em 0 0 -1.3em;transform:rotate(-16deg) scaleY(.46);pointer-events:none}
	.rt-gx svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;transform-origin:50% 50%}
	@media(prefers-reduced-motion:no-preference){.rt-on .rt-o b{animation:rt-orbit 12s linear infinite,rt-behind 12s steps(1,end) infinite;animation-delay:calc(var(--rt-d) + var(--ph))}
	.rt-on .rt-gx svg{animation:rt-turn 24s steps(240,end) infinite;animation-delay:var(--rt-d)}
	}
	@keyframes rt-orbit{0%{transform:translate3d(0,-.345em,0);animation-timing-function:steps(5,end)}
	4.1667%{transform:translate3d(.298em,-.333em,0);animation-timing-function:steps(5,end)}
	8.3333%{transform:translate3d(.575em,-.299em,0);animation-timing-function:steps(5,end)}
	12.5%{transform:translate3d(.813em,-.244em,0);animation-timing-function:steps(5,end)}
	16.6667%{transform:translate3d(.996em,-.173em,0);animation-timing-function:steps(5,end)}
	20.8333%{transform:translate3d(1.111em,-.089em,0);animation-timing-function:steps(5,end)}
	25%{transform:translate3d(1.15em,0,0);animation-timing-function:steps(5,end)}
	29.1667%{transform:translate3d(1.111em,.089em,0);animation-timing-function:steps(5,end)}
	33.3333%{transform:translate3d(.996em,.172em,0);animation-timing-function:steps(5,end)}
	37.5%{transform:translate3d(.813em,.244em,0);animation-timing-function:steps(5,end)}
	41.6667%{transform:translate3d(.575em,.299em,0);animation-timing-function:steps(5,end)}
	45.8333%{transform:translate3d(.298em,.333em,0);animation-timing-function:steps(5,end)}
	50%{transform:translate3d(0,.345em,0);animation-timing-function:steps(5,end)}
	54.1667%{transform:translate3d(-.298em,.333em,0);animation-timing-function:steps(5,end)}
	58.3333%{transform:translate3d(-.575em,.299em,0);animation-timing-function:steps(5,end)}
	62.5%{transform:translate3d(-.813em,.244em,0);animation-timing-function:steps(5,end)}
	66.6667%{transform:translate3d(-.996em,.173em,0);animation-timing-function:steps(5,end)}
	70.8333%{transform:translate3d(-1.111em,.089em,0);animation-timing-function:steps(5,end)}
	75%{transform:translate3d(-1.15em,0,0);animation-timing-function:steps(5,end)}
	79.1667%{transform:translate3d(-1.111em,-.089em,0);animation-timing-function:steps(5,end)}
	83.3333%{transform:translate3d(-.996em,-.173em,0);animation-timing-function:steps(5,end)}
	87.5%{transform:translate3d(-.813em,-.244em,0);animation-timing-function:steps(5,end)}
	91.6667%{transform:translate3d(-.575em,-.299em,0);animation-timing-function:steps(5,end)}
	95.8333%{transform:translate3d(-.298em,-.333em,0);animation-timing-function:steps(5,end)}
	to{transform:translate3d(0,-.345em,0)}
	}
	@keyframes rt-behind{0%{opacity:0}
	8.3333%{opacity:1}
	91.6667%{opacity:0}
	to{opacity:0}
	}
	@keyframes rt-turn{0%{transform:rotate(0)}
	to{transform:rotate(360deg)}
	}
</style>
