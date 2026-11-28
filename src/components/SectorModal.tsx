import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { SectorType } from '@/types/editor';

export interface SectorFormValues {
  name: string;
  color: string;
  type: SectorType;
}

export interface ScreenRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface SectorModalProps {
  // Screen box of the sector outline: the card opens beside it, so the outline stays visible
  anchor: ScreenRect;
  mode: 'create' | 'edit';
  initial?: SectorFormValues;
  saving: boolean;
  error: string | null;
  // Names already used by other sectors of the plant (lower case)
  takenNames: string[];
  onSubmit: (values: SectorFormValues) => void;
  onCancel: () => void;
}

const SECTOR_COLORS: { value: string; name: string }[] = [
  { value: '#007AFF', name: 'Blue' },
  { value: '#34C759', name: 'Green' },
  { value: '#FF9500', name: 'Orange' },
  { value: '#AF52DE', name: 'Purple' },
  { value: '#FF3B30', name: 'Red' },
  { value: '#5AC8FA', name: 'Teal' },
  { value: '#FFD60A', name: 'Yellow' },
  { value: '#FF6482', name: 'Pink' },
];

const SECTOR_TYPE_OPTIONS: { id: SectorType; label: string }[] = [
  { id: 'laboratory', label: 'Laboratory' },
  { id: 'industrial', label: 'Industrial Area' },
  { id: 'corridor', label: 'Corridor' },
  { id: 'storage', label: 'Storage' },
  { id: 'custom', label: 'Custom' },
];

const MARGIN = 12;
const GAP = 16;
const TOP_BAR = 56;

// Beside the outline (right first, then left); over it only when neither side fits. Always inside the window.
const placeBeside = (anchor: ScreenRect, width: number, height: number, viewW: number, viewH: number) => {
  const maxLeft = viewW - width - MARGIN;
  const maxTop = viewH - height - MARGIN;
  let left: number;
  if (anchor.right + GAP + width <= viewW - MARGIN) left = anchor.right + GAP;
  else if (anchor.left - GAP - width >= MARGIN) left = anchor.left - GAP - width;
  else left = (anchor.left + anchor.right) / 2 - width / 2;
  const top = (anchor.top + anchor.bottom) / 2 - height / 2;
  return {
    left: Math.max(MARGIN, Math.min(left, maxLeft)),
    top: Math.max(TOP_BAR, Math.min(top, maxTop)),
  };
};

const SectorModal = ({ anchor, mode, initial, saving, error, takenNames, onSubmit, onCancel }: SectorModalProps) => {
  const [name, setName] = useState(initial?.name ?? '');
  const [color, setColor] = useState(initial?.color ?? SECTOR_COLORS[0].value);
  const [type, setType] = useState<SectorType>(initial?.type ?? 'custom');
  const cardRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const titleId = useId();
  const nameId = useId();
  const nameErrorId = useId();

  // Placed again whenever the card changes size (an error message appears) or the window resizes,
  // so Cancel/Create are never cut off
  const { left: aLeft, top: aTop, right: aRight, bottom: aBottom } = anchor;
  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    const place = () => {
      // offset* ignores the scale-in animation transform, which would under-measure the card
      const width = card.offsetWidth;
      const height = card.offsetHeight;
      const next = placeBeside(
        { left: aLeft, top: aTop, right: aRight, bottom: aBottom },
        width,
        height,
        window.innerWidth,
        window.innerHeight,
      );
      setPosition((prev) => (prev && prev.left === next.left && prev.top === next.top ? prev : next));
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(card);
    window.addEventListener('resize', place);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [aLeft, aTop, aRight, aBottom]);

  const trimmed = name.trim();
  const duplicate = trimmed !== '' && takenNames.includes(trimmed.toLowerCase());
  const nameError = duplicate ? `A sector named "${trimmed}" already exists in this plant.` : null;
  const canSubmit = trimmed !== '' && !duplicate && !saving;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (canSubmit) onSubmit({ name: trimmed, color, type });
  };

  return (
    <>
      <div className="fixed inset-0 z-50" onClick={saving ? undefined : onCancel} aria-hidden="true" />
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        translate="no"
        onKeyDown={(e) => {
          if (e.key === 'Escape' && !saving) {
            e.stopPropagation();
            onCancel();
          }
        }}
        className="fixed z-50 w-72 toolbar-island p-4 animate-scale-in"
        style={position ?? { left: anchor.right, top: anchor.top, visibility: 'hidden' }}
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
          <h2 id={titleId} className="text-sm font-semibold text-foreground">
            {mode === 'create' ? 'New sector' : 'Edit sector'}
          </h2>

          <div>
            <label htmlFor={nameId} className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
              Sector name
            </label>
            <input
              id={nameId}
              autoFocus
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Assembly Line A"
              aria-invalid={nameError ? true : undefined}
              aria-describedby={nameError ? nameErrorId : undefined}
              className="mt-1 w-full px-3 py-2 rounded-lg bg-secondary text-foreground text-sm placeholder:text-muted-foreground outline-none focus:ring-2 focus:ring-primary/30 transition-shadow"
            />
            {nameError && (
              <p id={nameErrorId} className="mt-1 text-xs text-destructive">
                {nameError}
              </p>
            )}
          </div>

          <fieldset>
            <legend className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Color</legend>
            <div className="flex gap-1.5 mt-1.5">
              {SECTOR_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  aria-label={c.name}
                  aria-pressed={color === c.value}
                  onClick={() => setColor(c.value)}
                  className={`w-6 h-6 rounded-full transition-all duration-200 ${
                    color === c.value ? 'ring-2 ring-offset-2 ring-offset-card ring-primary scale-110' : 'hover:scale-110'
                  }`}
                  style={{ backgroundColor: c.value }}
                />
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Type</legend>
            <div className="flex flex-wrap gap-1 mt-1.5">
              {SECTOR_TYPE_OPTIONS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={type === t.id}
                  onClick={() => setType(t.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all duration-200 ${
                    type === t.id
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-secondary text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </fieldset>

          {error && (
            <p role="alert" className="text-xs text-destructive bg-destructive/10 rounded-lg px-3 py-2">
              {error} Your changes are kept; try again.
            </p>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              disabled={saving}
              className="flex-1 py-2 rounded-lg bg-secondary text-muted-foreground text-xs font-medium hover:text-foreground transition-colors disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="flex-1 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium disabled:opacity-40 transition-opacity inline-flex items-center justify-center gap-1.5"
            >
              {saving && <Loader2 size={12} className="animate-spin" aria-hidden="true" />}
              {saving ? 'Saving…' : mode === 'create' ? 'Create' : 'Save'}
            </button>
          </div>
        </form>
      </div>
    </>
  );
};

export default SectorModal;
