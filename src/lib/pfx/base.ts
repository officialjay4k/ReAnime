// Shared scaffolding for every profile effect (ported from reanime.cz).
export default `.pfx .z-full{position: absolute; inset: 0; width: 100%; height: 100%;}
.pfx-a .z-c{position: absolute; overflow: visible;}
.pfx .z-ring{position: absolute; left: -.5em; top: -.5em; width: 1em; height: 1em; border-radius: 50%;}
.pfx .z-pop{border: .035em solid var(--c); box-shadow: 0 0 .12em var(--c), inset 0 0 .1em var(--c); opacity: 0; animation: pfx-fx-ring var(--t, .6s) var(--d) cubic-bezier(.2,.7,.3,1) forwards;}
@keyframes pfx-fx-ring{0%{opacity:1; transform:scale(.95)} 100%{opacity:0; transform:scale(var(--to, 2.7))}}
@keyframes pfx-fx-in{from{opacity:0} to{opacity:1}}
@keyframes pfx-fx-breath{from{opacity:1} to{opacity:.5}}
@keyframes pfx-fx-spin{to{transform:rotate(360deg)}}
.pfx .z-lpg{position: absolute; inset: 0; animation: pfx-fx-in .6s var(--t0) both;}
.pfx .z-lpg.z-e{animation-delay: var(--te, 600ms);}
.pfx-a .z-lpg{inset: auto; left: 0; top: 0; width: 0; height: 0;}
.pfx .z-fw{position: absolute; top: 0; left: var(--x); width: 0; height: 100%; animation: pfx-fw-fall var(--t) steps(var(--n), end) var(--d) infinite;}
@keyframes pfx-fw-fall{from{transform:translateY(-18%)} to{transform:translateY(114%)}}
.pfx .z-fw.z-up{animation-name: pfx-fw-rise;}
@keyframes pfx-fw-rise{from{transform:translateY(112%)} to{transform:translateY(-14%)}}
.pfx .z-fw > i{position: absolute; left: 0; top: 0; animation: pfx-fw-sway var(--ts) steps(var(--ns), end) infinite alternate;}
@keyframes pfx-fw-sway{from{transform:translateX(calc(var(--sw) * -1)) rotate(calc(var(--r) * -1))} to{transform:translateX(var(--sw)) rotate(var(--r))}}
.pfx.z-m-loop .z-in{display: none !important;}
.pfx.z-m-loop .z-io{animation-duration: 1ms !important; animation-delay: 0s !important;}
.pfx { pointer-events: none; }
.pfx-b { position: absolute; inset: 0; overflow: hidden; -webkit-mask-image: linear-gradient(to bottom, #000 58%, transparent 98%); mask-image: linear-gradient(to bottom, #000 58%, transparent 98%); }
/* Washes cover the whole banner, however wide, and can be turned down
   (--pfx-tint) where there is a picture under them worth seeing. */
.pfx-b > .z-bleed { position: absolute; inset: 0; opacity: var(--pfx-tint, 1); }
/* The art keeps to a column: it starts below anything covering the banner's
   top (--pfx-top), is no wider than --pfx-max so it keeps its proportions on
   a very wide banner, and fades out at its sides by --pfx-fade when it is
   narrower than the banner. Its children size themselves from its width. */
.pfx-b > .z-art { position: absolute; top: var(--pfx-top, 0px); bottom: 0; left: 50%; width: min(100%, var(--pfx-max, 100%)); translate: -50% 0; overflow: hidden; container-type: inline-size; -webkit-mask-image: linear-gradient(90deg, transparent, #000 var(--pfx-fade, 0%), #000 calc(100% - var(--pfx-fade, 0%)), transparent); mask-image: linear-gradient(90deg, transparent, #000 var(--pfx-fade, 0%), #000 calc(100% - var(--pfx-fade, 0%)), transparent); }
.pfx-box { position: absolute; inset: 0; container-type: size; pointer-events: none; }
.pfx-a { position: absolute; left: 50%; top: 50%; width: 0; height: 0; font-size: 100cqw; }
.pfx.z-fx-off * { animation-play-state: paused !important; }
@media (prefers-reduced-motion: reduce) {
	.pfx .z-in { display: none !important; }
	.pfx * { animation: none !important; }
}
`;
