/**
 * Move a node to the end of `<body>`.
 *
 * Fixed overlays inside the layout sit under an ancestor that carries a transform
 * (the shell's slide animation), which makes `position: fixed` resolve against that
 * ancestor instead of the viewport — the auth panel was landing 1039px down a
 * 1000px-tall viewport. Portalling the overlay is what keeps it centred.
 */
export function portal(node: HTMLElement) {
        if (typeof document === 'undefined') return;
        document.body.appendChild(node);
        return {
                destroy() {
                        node.remove();
                }
        };
}
