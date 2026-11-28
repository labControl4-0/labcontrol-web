// Mouse cursors for the drawing tools: a thin crosshair marks the exact point the click hits,
// and a small copy of the toolbar icon beside it says which tool is active.
// White halo under dark ink keeps both readable on the light and the dark canvas.

const HOTSPOT = 8;

// Icon paths from lucide (24x24), the same icons the toolbar shows
const ICONS = {
  pencil:
    '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
  square: '<rect width="18" height="18" x="3" y="3" rx="2"/>',
  cpu:
    '<rect width="16" height="16" x="4" y="4" rx="2"/><rect width="6" height="6" x="9" y="9" rx="1"/><path d="M15 2v2M15 20v2M2 15h2M2 9h2M20 15h2M20 9h2M9 2v2M9 20v2"/>',
};

const crosshair = `M${HOTSPOT} 1v5M${HOTSPOT} 10v5M1 ${HOTSPOT}h5M10 ${HOTSPOT}h5`;

const toolCursor = (icon: string) => {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" fill="none" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="${crosshair}" stroke="#fff" stroke-width="3.5"/>` +
    `<path d="${crosshair}" stroke="#111" stroke-width="1.5"/>` +
    `<g transform="translate(14 14) scale(0.7)">` +
    `<g stroke="#fff" stroke-width="5">${icon}</g>` +
    `<g stroke="#111" stroke-width="2.2">${icon}</g>` +
    `</g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${HOTSPOT} ${HOTSPOT}, crosshair`;
};

export const TOOL_CURSORS = {
  polygon: toolCursor(ICONS.pencil),
  rectangle: toolCursor(ICONS.square),
  machine: toolCursor(ICONS.cpu),
};
