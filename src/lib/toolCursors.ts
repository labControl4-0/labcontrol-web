// Mouse cursors for the drawing tools: the cursor is the toolbar icon itself.
// The click point (hotspot) sits where the tool acts: the pencil tip, the square's top-left
// corner (where the drag starts) and the chip's centre (where the machine goes).
// White halo under dark ink keeps the icon readable on the light and the dark canvas.

// Icon paths from lucide (24x24), the same icons the toolbar shows
const ICONS = {
  pencil:
    '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
  square: '<rect width="18" height="18" x="3" y="3" rx="2"/>',
  cpu:
    '<rect width="16" height="16" x="4" y="4" rx="2"/><rect width="6" height="6" x="9" y="9" rx="1"/><path d="M15 2v2M15 20v2M2 15h2M2 9h2M20 15h2M20 9h2M9 2v2M9 20v2"/>',
};

const PADDING = 4; // room for the white halo around the 24px icon
const SIZE = 24 + PADDING * 2;

const iconCursor = (icon: string, hotspot: { x: number; y: number }) => {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}" fill="none" stroke-linecap="round" stroke-linejoin="round">` +
    `<g transform="translate(${PADDING} ${PADDING})">` +
    `<g stroke="#fff" stroke-width="4.5">${icon}</g>` +
    `<g stroke="#111" stroke-width="2">${icon}</g>` +
    `</g></svg>`;
  // Hotspot in icon coordinates, shifted by the padding
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${hotspot.x + PADDING} ${hotspot.y + PADDING}, crosshair`;
};

export const TOOL_CURSORS = {
  polygon: iconCursor(ICONS.pencil, { x: 2, y: 22 }),
  rectangle: iconCursor(ICONS.square, { x: 3, y: 3 }),
  machine: iconCursor(ICONS.cpu, { x: 12, y: 12 }),
};
