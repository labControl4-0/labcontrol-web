import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Cpu, Maximize, Minus, Pencil, Plus, Trash2 } from 'lucide-react';
import { Point, Sector, Machine, Tool, Selection } from '@/types/editor';
import { GRID_SIZE, MACHINE_SIZE, boundingBox, centroid, findSectorAt, samePoint, snapToGrid } from '@/lib/geometry';
import { TOOL_CURSORS } from '@/lib/toolCursors';
import { MACHINE_STATUS_FILL, MACHINE_STATUS_LABEL } from '@/lib/machineStatus';
import type { ScreenRect } from './SectorModal';

interface CanvasProps {
  tool: Tool;
  gridEnabled: boolean;
  sectors: Sector[];
  machines: Machine[];
  selection: Selection | null;
  // Corners of the sector being drawn
  drawingPoints: Point[];
  // Closed outline waiting for its name, and spot waiting for the machine form: both stay visible
  draftSector: Point[] | null;
  draftMachine: Point | null;
  unsavedMachineIds: string[];
  // Hides the floating toolbar while a form is open
  interactionLocked: boolean;
  onSelect: (selection: Selection | null) => void;
  onAddPoint: (point: Point) => void;
  // anchor = screen box of the outline; the name form opens beside it
  onClosePolygon: (anchor: ScreenRect) => void;
  // Rectangle tool: the four corners of the dragged box
  onDrawRectangle: (points: Point[], anchor: ScreenRect) => void;
  onPlaceMachine: (point: Point) => void;
  onMoveMachine: (id: string, position: Point) => void;
  onEdit: (selection: Selection, anchor: ScreenRect) => void;
  onDelete: (selection: Selection) => void;
}

interface View {
  zoom: number;
  pan: Point;
}

export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 4;
const CLOSE_THRESHOLD = 15; // screen pixels around the first corner that close the outline
const CLICK_TOLERANCE = 4; // pointer travel below this is a click, above it a pan or drag
const HALF = MACHINE_SIZE / 2;

// Screen area not covered by the top bar, left toolbar, right panel and bottom controls
const visibleArea = () => ({
  left: 84,
  top: 64,
  right: Math.max(window.innerWidth - 292, 300),
  bottom: Math.max(window.innerHeight - 64, 200),
});

const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

const fitView = (sectors: Sector[], machines: Machine[], maxZoom: number): View | null => {
  const points = [
    ...sectors.flatMap((s) => s.points),
    ...machines.flatMap((m) => [
      { x: m.position.x - HALF, y: m.position.y - HALF },
      { x: m.position.x + HALF, y: m.position.y + HALF },
    ]),
  ];
  if (points.length === 0) return null;
  const box = boundingBox(points);
  const area = visibleArea();
  const padding = 32;
  const availW = area.right - area.left - padding * 2;
  const availH = area.bottom - area.top - padding * 2;
  const zoom = clampZoom(Math.min(maxZoom, availW / Math.max(box.width, 1), availH / Math.max(box.height, 1)));
  return {
    zoom,
    pan: {
      x: (area.left + area.right) / 2 - (box.minX + box.width / 2) * zoom,
      y: (area.top + area.bottom) / 2 - (box.minY + box.height / 2) * zoom,
    },
  };
};

type Gesture =
  | { kind: 'pan'; startScreen: Point; startPan: Point; moved: boolean; pendingSelect: Selection | null; button: number }
  | { kind: 'drag'; id: string; startCanvas: Point; origin: Point; current: Point; moved: boolean }
  | { kind: 'rect'; start: Point; current: Point };

const rectCorners = (a: Point, b: Point): Point[] => {
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxY = Math.max(a.y, b.y);
  return [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: maxX, y: maxY },
    { x: minX, y: maxY },
  ];
};

const Canvas = ({
  tool,
  gridEnabled,
  sectors,
  machines,
  selection,
  drawingPoints,
  draftSector,
  draftMachine,
  unsavedMachineIds,
  interactionLocked,
  onSelect,
  onAddPoint,
  onClosePolygon,
  onDrawRectangle,
  onPlaceMachine,
  onMoveMachine,
  onEdit,
  onDelete,
}: CanvasProps) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [view, setView] = useState<View>({ zoom: 1, pan: { x: 0, y: 0 } });
  const viewRef = useRef(view);
  viewRef.current = view;
  const [gesture, setGesture] = useState<Gesture | null>(null);
  const [mousePos, setMousePos] = useState<Point | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [windowSize, setWindowSize] = useState({ w: window.innerWidth, h: window.innerHeight });

  const { zoom, pan } = view;

  const screenToCanvas = useCallback((sx: number, sy: number): Point => {
    const rect = svgRef.current?.getBoundingClientRect();
    const { zoom: z, pan: p } = viewRef.current;
    return { x: (sx - (rect?.left ?? 0) - p.x) / z, y: (sy - (rect?.top ?? 0) - p.y) / z };
  }, []);

  const canvasToScreen = useCallback((cx: number, cy: number): Point => {
    const rect = svgRef.current?.getBoundingClientRect();
    const { zoom: z, pan: p } = viewRef.current;
    return { x: cx * z + p.x + (rect?.left ?? 0), y: cy * z + p.y + (rect?.top ?? 0) };
  }, []);

  const zoomAt = useCallback((factor: number, screenX: number, screenY: number) => {
    setView((v) => {
      const zoomNext = clampZoom(v.zoom * factor);
      if (zoomNext === v.zoom) return v;
      const rect = svgRef.current?.getBoundingClientRect();
      const mx = screenX - (rect?.left ?? 0);
      const my = screenY - (rect?.top ?? 0);
      return {
        zoom: zoomNext,
        pan: { x: mx - (mx - v.pan.x) * (zoomNext / v.zoom), y: my - (my - v.pan.y) * (zoomNext / v.zoom) },
      };
    });
  }, []);

  const zoomAtCenter = (factor: number) => {
    const area = visibleArea();
    zoomAt(factor, (area.left + area.right) / 2, (area.top + area.bottom) / 2);
  };

  const fitToContent = useCallback(
    (maxZoom: number) => {
      const next = fitView(sectors, machines, maxZoom);
      if (next) setView(next);
      else setView({ zoom: 1, pan: { x: 0, y: 0 } });
    },
    [sectors, machines],
  );

  // Start with the whole plan in view (never enlarged past 100%), so nothing hides under the toolbars
  const fittedOnce = useRef(false);
  useLayoutEffect(() => {
    if (fittedOnce.current) return;
    fittedOnce.current = true;
    const next = fitView(sectors, machines, 1);
    if (next) setView(next);
  }, [sectors, machines]);

  useEffect(() => {
    const onResize = () => setWindowSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Esc while dragging a rectangle drops only the rectangle, not the tool
  useEffect(() => {
    if (gesture?.kind !== 'rect') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      setGesture(null);
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [gesture?.kind]);

  // React registers wheel listeners as passive, so preventDefault there cannot stop the browser
  // from zooming the whole page (Ctrl+wheel, touchpad pinch). A native non-passive listener can.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const lines = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const delta = Math.max(-200, Math.min(200, e.deltaY * lines));
      // Pinch arrives as ctrl+wheel with small deltas; a mouse notch is ~100
      const intensity = e.ctrlKey ? 0.01 : 0.0015;
      zoomAt(Math.exp(-delta * intensity), e.clientX, e.clientY);
    };
    const blockGesture = (e: Event) => e.preventDefault(); // Safari pinch
    svg.addEventListener('wheel', onWheel, { passive: false });
    svg.addEventListener('gesturestart', blockGesture);
    svg.addEventListener('gesturechange', blockGesture);
    return () => {
      svg.removeEventListener('wheel', onWheel);
      svg.removeEventListener('gesturestart', blockGesture);
      svg.removeEventListener('gesturechange', blockGesture);
    };
  }, [zoomAt]);

  const targetOf = (el: EventTarget | null): Selection | null => {
    if (!(el instanceof Element)) return null;
    const machineEl = el.closest('[data-machine-id]');
    if (machineEl) return { type: 'machine', id: machineEl.getAttribute('data-machine-id') ?? '' };
    const sectorEl = el.closest('[data-sector-id]');
    if (sectorEl) return { type: 'sector', id: sectorEl.getAttribute('data-sector-id') ?? '' };
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 && e.button !== 1) return;
    svgRef.current?.setPointerCapture?.(e.pointerId);
    const target = targetOf(e.target);
    if (e.button === 0 && tool === 'rectangle') {
      const start = snapToGrid(screenToCanvas(e.clientX, e.clientY), gridEnabled);
      setGesture({ kind: 'rect', start, current: start });
      return;
    }
    if (e.button === 0 && tool === 'select' && target?.type === 'machine') {
      const machine = machines.find((m) => m.id === target.id);
      if (!machine) return;
      onSelect(target);
      setGesture({
        kind: 'drag',
        id: machine.id,
        startCanvas: screenToCanvas(e.clientX, e.clientY),
        origin: machine.position,
        current: machine.position,
        moved: false,
      });
      return;
    }
    setGesture({
      kind: 'pan',
      startScreen: { x: e.clientX, y: e.clientY },
      startPan: viewRef.current.pan,
      moved: false,
      pendingSelect: tool === 'select' ? target : null,
      button: e.button,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const canvasPoint = screenToCanvas(e.clientX, e.clientY);
    setMousePos(snapToGrid(canvasPoint, gridEnabled));
    const over = targetOf(e.target);
    setHovered(over ? over.id : null);
    if (!gesture) return;
    if (gesture.kind === 'rect') {
      setGesture({ ...gesture, current: snapToGrid(canvasPoint, gridEnabled) });
      return;
    }
    if (gesture.kind === 'pan') {
      const dx = e.clientX - gesture.startScreen.x;
      const dy = e.clientY - gesture.startScreen.y;
      if (!gesture.moved && Math.hypot(dx, dy) < CLICK_TOLERANCE) return;
      if (!gesture.moved) setGesture({ ...gesture, moved: true });
      setView((v) => ({ ...v, pan: { x: gesture.startPan.x + dx, y: gesture.startPan.y + dy } }));
      return;
    }
    const next = snapToGrid(
      {
        x: gesture.origin.x + canvasPoint.x - gesture.startCanvas.x,
        y: gesture.origin.y + canvasPoint.y - gesture.startCanvas.y,
      },
      gridEnabled,
    );
    const moved = gesture.moved || Math.hypot(next.x - gesture.origin.x, next.y - gesture.origin.y) > 0;
    setGesture({ ...gesture, current: next, moved });
  };

  const handleClick = (screen: Point, pendingSelect: Selection | null) => {
    if (tool === 'select') {
      onSelect(pendingSelect);
      return;
    }
    const point = snapToGrid(screenToCanvas(screen.x, screen.y), gridEnabled);
    if (tool === 'machine') {
      onPlaceMachine(point);
      return;
    }
    if (drawingPoints.length > 2) {
      const first = canvasToScreen(drawingPoints[0].x, drawingPoints[0].y);
      if (Math.hypot(screen.x - first.x, screen.y - first.y) < CLOSE_THRESHOLD) {
        onClosePolygon(screenBox(drawingPoints));
        return;
      }
    }
    onAddPoint(point);
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    svgRef.current?.releasePointerCapture?.(e.pointerId);
    const current = gesture;
    setGesture(null);
    if (!current) return;
    if (current.kind === 'drag') {
      if (current.moved) onMoveMachine(current.id, current.current);
      return;
    }
    if (current.kind === 'rect') {
      // A click without dragging draws nothing; the hint explains the gesture
      if (current.start.x === current.current.x || current.start.y === current.current.y) return;
      const corners = rectCorners(current.start, current.current);
      onDrawRectangle(corners, screenBox(corners));
      return;
    }
    if (!current.moved && current.button === 0) handleClick({ x: e.clientX, y: e.clientY }, current.pendingSelect);
  };

  const screenBox = (points: Point[]): ScreenRect => {
    const box = boundingBox(points);
    const a = canvasToScreen(box.minX, box.minY);
    const b = canvasToScreen(box.maxX, box.maxY);
    return { left: a.x, top: a.y, right: b.x, bottom: b.y };
  };

  const anchorOf = (target: Selection): ScreenRect => {
    const middle = { left: window.innerWidth / 2, top: window.innerHeight / 2, right: window.innerWidth / 2, bottom: window.innerHeight / 2 };
    if (target.type === 'machine') {
      const m = machines.find((x) => x.id === target.id);
      return m
        ? screenBox([
            { x: m.position.x - HALF, y: m.position.y - HALF },
            { x: m.position.x + HALF, y: m.position.y + HALF },
          ])
        : middle;
    }
    const s = sectors.find((x) => x.id === target.id);
    return s && s.points.length > 0 ? screenBox(s.points) : middle;
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (drawingPoints.length > 0 || interactionLocked) return;
    const target = targetOf(e.target);
    if (target) {
      onSelect(target);
      onDelete(target);
    }
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    if (tool !== 'select' || interactionLocked) return;
    // Pointer capture (used for dragging) retargets the double-click to the <svg>; look under the pointer instead
    const target = targetOf(document.elementFromPoint(e.clientX, e.clientY));
    if (target) onEdit(target, anchorOf(target));
  };

  const pointsToPath = (pts: Point[]) => pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ') + ' Z';

  const draggingId = gesture?.kind === 'drag' && gesture.moved ? gesture.id : null;
  const positionOf = (m: Machine) => (gesture?.kind === 'drag' && gesture.id === m.id ? gesture.current : m.position);

  // Grid covers exactly the visible canvas, whatever the zoom
  const gridRect = {
    x: Math.floor(-pan.x / zoom / GRID_SIZE) * GRID_SIZE - GRID_SIZE,
    y: Math.floor(-pan.y / zoom / GRID_SIZE) * GRID_SIZE - GRID_SIZE,
    w: windowSize.w / zoom + GRID_SIZE * 2,
    h: windowSize.h / zoom + GRID_SIZE * 2,
  };

  const closeHint =
    drawingPoints.length > 2 && mousePos
      ? (() => {
          const first = drawingPoints[0];
          return Math.hypot((mousePos.x - first.x) * zoom, (mousePos.y - first.y) * zoom) < CLOSE_THRESHOLD;
        })()
      : false;

  const cursor = (() => {
    if ((gesture?.kind === 'pan' && gesture.moved) || gesture?.kind === 'drag') return 'grabbing';
    if (tool === 'select') return 'default';
    // Tell before the click that a machine cannot go here
    if (tool === 'machine' && mousePos && !gesture && !findSectorAt(mousePos, sectors)) return 'not-allowed';
    return TOOL_CURSORS[tool];
  })();

  const rectPreview = gesture?.kind === 'rect' && !samePoint(gesture.start, gesture.current)
    ? rectCorners(gesture.start, gesture.current)
    : null;

  const hint = (() => {
    if (tool === 'polygon') {
      return drawingPoints.length === 0
        ? 'Click to place the first corner of the sector · Esc cancels'
        : 'Click the first corner to close the sector · Backspace removes the last corner · Esc cancels';
    }
    if (tool === 'rectangle') return 'Drag from one corner to the opposite corner to draw a sector · Esc cancels';
    if (tool === 'machine') {
      return sectors.length === 0
        ? 'Machines go inside sectors. Draw a sector first (S or D)'
        : 'Click inside a sector to place a machine · Esc cancels';
    }
    if (sectors.length === 0) return 'Start by drawing a sector: drag with the square (S) or click corners with the pencil (D)';
    if (selection) return 'Drag a machine to move it · Double-click to edit · Delete key or right-click to remove';
    return null;
  })();

  // Floating toolbar for the selected element
  const selectionToolbar = (() => {
    if (!selection || interactionLocked || gesture?.kind === 'drag') return null;
    let name = '';
    let screen: Point;
    if (selection.type === 'machine') {
      const m = machines.find((x) => x.id === selection.id);
      if (!m) return null;
      name = m.name;
      screen = canvasToScreen(m.position.x, m.position.y - HALF);
    } else {
      const s = sectors.find((x) => x.id === selection.id);
      if (!s || s.points.length === 0) return null;
      name = s.name;
      const box = boundingBox(s.points);
      screen = canvasToScreen(box.minX + box.width / 2, box.minY);
    }
    const label = name || (selection.type === 'sector' ? 'Untitled sector' : 'Untitled machine');
    return (
      <div
        role="toolbar"
        aria-label={`${selection.type === 'sector' ? 'Sector' : 'Machine'} ${label}`}
        className="fixed z-40 toolbar-island flex items-center gap-0.5 p-1 pl-2.5 animate-fade-in"
        style={{
          left: Math.min(Math.max(screen.x, 140), windowSize.w - 140),
          top: Math.max(screen.y - 44, 56),
          transform: 'translateX(-50%)',
        }}
      >
        <span className="text-xs font-medium text-foreground max-w-[160px] truncate mr-1">{label}</span>
        <button
          type="button"
          aria-label={`Edit ${selection.type} ${label}`}
          title="Edit"
          onClick={() => onEdit(selection, anchorOf(selection))}
          className="w-7 h-7 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
        >
          <Pencil size={13} />
        </button>
        <button
          type="button"
          aria-label={`Delete ${selection.type} ${label}`}
          title="Delete"
          onClick={() => onDelete(selection)}
          className="w-7 h-7 flex items-center justify-center rounded-lg text-muted-foreground hover:text-destructive hover:bg-secondary transition-colors"
        >
          <Trash2 size={13} />
        </button>
      </div>
    );
  })();

  return (
    <>
      <svg
        ref={svgRef}
        data-testid="floor-plan-canvas"
        className="absolute top-0 left-0 w-full h-full select-none"
        style={{ cursor, touchAction: 'none' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => setGesture(null)}
        onPointerLeave={() => {
          setMousePos(null);
          setHovered(null);
        }}
        onContextMenu={handleContextMenu}
        onDoubleClick={handleDoubleClick}
      >
        <defs>
          <pattern id="grid" width={GRID_SIZE} height={GRID_SIZE} patternUnits="userSpaceOnUse">
            <circle cx={GRID_SIZE / 2} cy={GRID_SIZE / 2} r={1 / zoom} fill="hsl(var(--canvas-grid))" />
          </pattern>
        </defs>

        <g transform={`translate(${pan.x},${pan.y}) scale(${zoom})`}>
          {gridEnabled && <rect x={gridRect.x} y={gridRect.y} width={gridRect.w} height={gridRect.h} fill="url(#grid)" />}

          {sectors.map((sector) => {
            const active = hovered === sector.id || (selection?.type === 'sector' && selection.id === sector.id);
            const c = sector.points.length > 0 ? centroid(sector.points) : { x: 0, y: 0 };
            return (
              <g key={sector.id} data-sector-id={sector.id}>
                <path
                  d={pointsToPath(sector.points)}
                  fill={sector.color}
                  fillOpacity={0.12}
                  stroke={sector.color}
                  strokeWidth={active ? 2 : 1}
                  strokeOpacity={active ? 1 : 0.5}
                  vectorEffect="non-scaling-stroke"
                />
                <text
                  x={c.x}
                  y={c.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="font-mono-canvas pointer-events-none"
                  fill={sector.color}
                  fontSize={12 / zoom}
                  fontWeight={600}
                >
                  {sector.name}
                </text>
              </g>
            );
          })}

          {rectPreview && (
            <path
              d={pointsToPath(rectPreview)}
              fill="hsl(var(--primary))"
              fillOpacity={0.08}
              stroke="hsl(var(--primary))"
              strokeWidth={1.5}
              strokeDasharray="4 4"
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
              data-testid="rectangle-preview"
            />
          )}

          {draftSector && (
            <path
              d={pointsToPath(draftSector)}
              fill="hsl(var(--primary))"
              fillOpacity={0.08}
              stroke="hsl(var(--primary))"
              strokeWidth={1.5}
              strokeDasharray="6 4"
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
            />
          )}

          {drawingPoints.length > 0 && (
            <g pointerEvents="none">
              <polyline
                points={[...drawingPoints, ...(mousePos ? [mousePos] : [])].map((p) => `${p.x},${p.y}`).join(' ')}
                fill="none"
                stroke="hsl(var(--primary))"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                vectorEffect="non-scaling-stroke"
              />
              {drawingPoints.map((p, i) => (
                <circle key={i} cx={p.x} cy={p.y} r={3 / zoom} fill="hsl(var(--primary))" />
              ))}
              {closeHint && (
                <circle
                  cx={drawingPoints[0].x}
                  cy={drawingPoints[0].y}
                  r={7 / zoom}
                  fill="none"
                  stroke="hsl(var(--primary))"
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </g>
          )}

          {machines.map((machine) => {
            const pos = positionOf(machine);
            const selected = selection?.type === 'machine' && selection.id === machine.id;
            const unsaved = unsavedMachineIds.includes(machine.id);
            return (
              <g
                key={machine.id}
                data-machine-id={machine.id}
                transform={`translate(${pos.x},${pos.y})`}
                style={{ cursor: tool === 'select' ? (draggingId === machine.id ? 'grabbing' : 'grab') : undefined }}
                opacity={draggingId === machine.id ? 0.85 : 1}
              >
                <title>{`${machine.name} · ${MACHINE_STATUS_LABEL[machine.status]}${unsaved ? ' · not saved' : ''}`}</title>
                <rect
                  x={-HALF}
                  y={-HALF}
                  width={MACHINE_SIZE}
                  height={MACHINE_SIZE}
                  rx={6}
                  fill="hsl(var(--card))"
                  stroke={unsaved ? 'hsl(var(--destructive))' : selected ? 'hsl(var(--primary))' : 'hsl(var(--border))'}
                  strokeWidth={selected || unsaved ? 2 : 1}
                  strokeDasharray={unsaved ? '4 3' : undefined}
                  vectorEffect="non-scaling-stroke"
                />
                <circle cx={8} cy={-8} r={3} fill={MACHINE_STATUS_FILL[machine.status]} />
                <foreignObject x={-8} y={-8} width={16} height={16} pointerEvents="none">
                  <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                    <Cpu size={12} />
                  </div>
                </foreignObject>
              </g>
            );
          })}

          {draftMachine && (
            <rect
              x={draftMachine.x - HALF}
              y={draftMachine.y - HALF}
              width={MACHINE_SIZE}
              height={MACHINE_SIZE}
              rx={6}
              fill="hsl(var(--card))"
              fillOpacity={0.6}
              stroke="hsl(var(--primary))"
              strokeWidth={1.5}
              strokeDasharray="4 3"
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
            />
          )}
        </g>
      </svg>

      {selectionToolbar}

      {hint && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-30 px-3 py-1.5 rounded-full bg-card/90 backdrop-blur-sm border border-border text-xs text-muted-foreground whitespace-nowrap pointer-events-none">
          {hint}
        </div>
      )}

      <div
        role="group"
        aria-label="Zoom"
        className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 flex items-center gap-0.5 p-1 rounded-full bg-card/90 backdrop-blur-sm border border-border text-muted-foreground"
      >
        <button
          type="button"
          aria-label="Zoom out"
          title="Zoom out"
          disabled={zoom <= MIN_ZOOM}
          onClick={() => zoomAtCenter(1 / 1.25)}
          className="w-7 h-7 flex items-center justify-center rounded-full hover:text-foreground hover:bg-secondary disabled:opacity-40 transition-colors"
        >
          <Minus size={14} />
        </button>
        <button
          type="button"
          aria-label={`Zoom ${Math.round(zoom * 100)}%. Reset to 100%`}
          title="Reset to 100%"
          onClick={() => zoomAtCenter(1 / zoom)}
          className="min-w-[52px] h-7 px-2 rounded-full text-xs font-medium tabular-nums text-foreground hover:bg-secondary transition-colors"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          aria-label="Zoom in"
          title="Zoom in"
          disabled={zoom >= MAX_ZOOM}
          onClick={() => zoomAtCenter(1.25)}
          className="w-7 h-7 flex items-center justify-center rounded-full hover:text-foreground hover:bg-secondary disabled:opacity-40 transition-colors"
        >
          <Plus size={14} />
        </button>
        <div className="w-px h-4 bg-border mx-0.5" />
        <button
          type="button"
          aria-label="Fit floor plan to screen"
          title="Fit to screen"
          onClick={() => fitToContent(2)}
          className="w-7 h-7 flex items-center justify-center rounded-full hover:text-foreground hover:bg-secondary transition-colors"
        >
          <Maximize size={13} />
        </button>
      </div>
    </>
  );
};

export default Canvas;
