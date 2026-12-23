/**
 * Liquid-glass materials for the three surfaces that already blurred a
 * translucent backdrop: the header bar, its search pill and the mobile bottom
 * nav. Presets keep each surface's own radius and base tint so the material
 * adds refraction rather than a new look. `createMaterial` is safe to build on
 * the server; the browser applies it after hydration.
 */
import { createMaterial } from 'svelte-liquid-glass';

/** Full-width header bar: square, mostly opaque so menu text keeps its contrast. */
export const headerGlass = createMaterial({
material: 'tinted',
radius: 0,
thickness: 10,
ior: 1.4,
blur: 20,
saturation: 1.15,
tint: 'rgba(5, 6, 10, 0.66)'
});

/** The pill search trigger: clear glass, radius pinned to the pill shape. */
export const searchGlass = createMaterial({
material: 'clear',
radius: 9999,
thickness: 10,
blur: 3,
saturation: 1.3,
tint: 'rgba(0, 0, 0, 0.32)'
});

/** Mobile bottom nav: square, slightly darker than the header for legibility. */
export const bottomNavGlass = createMaterial({
material: 'tinted',
radius: 0,
thickness: 8,
ior: 1.4,
blur: 18,
saturation: 1.15,
tint: 'rgba(4, 5, 9, 0.76)'
});

/**
 * Dropdown and popover glass. These menus sit over page content, so the
 * material provides the refracted rim while a `.lg-frost` pseudo-element
 * inside keeps the options readable. Pass `radius` per menu to keep its shape.
 */
export const menuGlass = createMaterial({
material: 'tinted',
radius: 10,
thickness: 14,
ior: 1.58,
blur: 5,
dispersion: 0.12,
saturation: 1.18,
tint: 'rgba(7, 8, 12, 0.42)'
});

/** Large translucent bars outside the header (footer). */
export const footerGlass = createMaterial({
material: 'tinted',
radius: 0,
thickness: 8,
ior: 1.4,
blur: 16,
saturation: 1.15,
tint: 'rgba(5, 6, 10, 0.74)'
});

/** Landing hero search field and similar transparent inputs/controls. */
export const fieldGlass = createMaterial({
material: 'clear',
radius: 12,
thickness: 8,
blur: 4,
saturation: 1.2,
tint: 'rgba(0, 0, 0, 0.34)'
});

/** Small transparent controls over artwork (hero arrows). */
export const controlGlass = createMaterial({
material: 'clear',
radius: 4,
thickness: 6,
blur: 3,
saturation: 1.2,
tint: 'rgba(0, 0, 0, 0.38)'
});
