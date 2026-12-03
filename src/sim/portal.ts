/**
 * Stable DOM target for the drei Html hotspot portals (set by App, read by
 * Hotspots). drei Html's default target switches from the canvas parent to
 * events.connected shortly after mount, and during that switch one portal's
 * React root randomly never renders — leaving an empty portal div and a
 * missing pill (observed: 6 of 7 pills in the DOM, a different one each
 * run). A fixed portal set before the Canvas mounts never switches, so
 * every portal mounts exactly once.
 */
export const pillPortal: { current: HTMLDivElement | null } = { current: null };

/**
 * Same holder, typed the way drei Html's `portal` prop wants it. Safe: App
 * renders the layer (and attaches its ref) before the Canvas mounts, so
 * `current` is set before any Html reads it.
 */
export const pillPortalRef = pillPortal as unknown as { current: HTMLElement };
