import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AlertCircle, Check, Loader2, RotateCw } from 'lucide-react';
import TopNav from '@/components/TopNav';
import LeftToolbar from '@/components/LeftToolbar';
import DashboardPanel from '@/components/DashboardPanel';
import Canvas from '@/components/Canvas';
import SectorModal, { SectorFormValues, ScreenRect } from '@/components/SectorModal';
import MachineModal, { MachineFormValues } from '@/components/MachineModal';
import DeleteConfirmModal from '@/components/DeleteConfirmModal';
import { createSector, getSectorsByPlant, deleteSector, updateSector } from '@/services/sectorService';
import {
  getMachinesByPlant,
  createMachineApi,
  deleteMachine,
  updateMachineApi,
  machineToInput,
} from '@/services/machineApiService';
import { getPlantById } from '@/services/plantService';
import { ApiError } from '@/services/apiError';
import { Sector, Machine, Point, Tool, Selection } from '@/types/editor';
import { findSectorAt, isPointInPolygon, samePoint, validateMachinePlacement, validateSectorPolygon } from '@/lib/geometry';
import { normalizeMachineStatus } from '@/lib/machineStatus';
import { usePlantSummary } from '@/hooks/use-plant-summary';

// The bell only needs the number of open alerts: the plant summary gives it in one request
const BELL_REFRESH_MS = 30_000;

type SectorForm =
  | { mode: 'create'; points: Point[]; anchor: ScreenRect }
  | { mode: 'edit'; sectorId: string; anchor: ScreenRect };

type MachineForm = { mode: 'create'; position: Point; sectorId: string } | { mode: 'edit'; machineId: string };

const messageOf = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Could not reach the server. Check your connection and try again.';

const lowerNames = (items: { id: string; name: string }[], exceptId?: string) =>
  items.filter((i) => i.id !== exceptId).map((i) => i.name.trim().toLowerCase());

// Machines removed together with a sector: linked by sectorId, plus older rows without one that sit inside it
const machinesOfSector = (sector: Sector, machines: Machine[]) =>
  machines.filter(
    (m) => m.sectorId === sector.id || (m.sectorId == null && isPointInPolygon(m.position, sector.points)),
  );

const isTypingTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

const BlueprintPage = () => {
  const { plantId } = useParams<{ plantId: string }>();
  const [plantName, setPlantName] = useState('');
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const [tool, setTool] = useState<Tool>('select');
  const [gridEnabled, setGridEnabled] = useState(true);
  const [sectors, setSectors] = useState<Sector[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);
  const machinesRef = useRef(machines);
  machinesRef.current = machines;
  const [selection, setSelection] = useState<Selection | null>(null);

  const [drawingPoints, setDrawingPoints] = useState<Point[]>([]);
  const [redoPoints, setRedoPoints] = useState<Point[]>([]);

  const [sectorForm, setSectorForm] = useState<SectorForm | null>(null);
  const [machineForm, setMachineForm] = useState<MachineForm | null>(null);
  const [formSaving, setFormSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Selection | null>(null);

  const [pending, setPending] = useState(0);
  const [unsavedMachineIds, setUnsavedMachineIds] = useState<string[]>([]);

  const formOpen = sectorForm !== null || machineForm !== null || deleteTarget !== null;

  // Open alerts of the plant for the bell in the top bar
  const summaryQuery = usePlantSummary(loadState === 'ready' ? (plantId ?? '') : '', BELL_REFRESH_MS);
  const openAlerts = summaryQuery.data?.openEventsCount;

  useEffect(() => {
    if (!plantId) return;
    let cancelled = false;
    setLoadState('loading');
    Promise.all([getPlantById(plantId), getSectorsByPlant(plantId), getMachinesByPlant(plantId)])
      .then(([plant, sectorList, machineList]) => {
        if (cancelled) return;
        setPlantName(plant.name);
        setSectors(sectorList);
        setMachines(machineList);
        setUnsavedMachineIds([]);
        setLoadState('ready');
      })
      .catch((error) => {
        if (cancelled) return;
        setLoadError(messageOf(error));
        setLoadState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [plantId, reloadKey]);

  // Ctrl+wheel and touchpad pinch must zoom the floor plan only, never the whole page
  useEffect(() => {
    const blockPageZoom = (e: WheelEvent) => {
      if (e.ctrlKey) e.preventDefault();
    };
    window.addEventListener('wheel', blockPageZoom, { passive: false });
    return () => window.removeEventListener('wheel', blockPageZoom);
  }, []);

  const track = useCallback(async <T,>(request: Promise<T>): Promise<T> => {
    setPending((n) => n + 1);
    try {
      return await request;
    } finally {
      setPending((n) => n - 1);
    }
  }, []);

  // After a failed delete the screen may differ from the database: read both lists again
  const resync = useCallback(async () => {
    if (!plantId) return;
    try {
      const [sectorList, machineList] = await Promise.all([getSectorsByPlant(plantId), getMachinesByPlant(plantId)]);
      setSectors(sectorList);
      setMachines(machineList);
    } catch {
      // The error toast already told the user; the next action or a reload will try again
    }
  }, [plantId]);

  const closeForms = () => {
    setSectorForm(null);
    setMachineForm(null);
    setFormError(null);
    setFormSaving(false);
  };

  // ---- Drawing ----

  const changeTool = (next: Tool) => {
    if (next !== 'polygon') {
      setDrawingPoints([]);
      setRedoPoints([]);
    }
    if (next !== 'select') setSelection(null);
    setTool(next);
  };

  const addPoint = (point: Point) => {
    const last = drawingPoints[drawingPoints.length - 1];
    if (last && samePoint(last, point)) return;
    setDrawingPoints([...drawingPoints, point]);
    setRedoPoints([]);
  };

  const undoPoint = () => {
    if (drawingPoints.length === 0) return;
    setRedoPoints([...redoPoints, drawingPoints[drawingPoints.length - 1]]);
    setDrawingPoints(drawingPoints.slice(0, -1));
  };

  const redoPoint = () => {
    if (redoPoints.length === 0) return;
    setDrawingPoints([...drawingPoints, redoPoints[redoPoints.length - 1]]);
    setRedoPoints(redoPoints.slice(0, -1));
  };

  const closePolygon = (anchor: ScreenRect) => {
    const problem = validateSectorPolygon(drawingPoints, sectors);
    if (problem) {
      // The corners stay on screen so the user can fix the outline
      toast.error(problem, { description: 'Keep drawing, or press Backspace to remove the last corner.' });
      return;
    }
    setFormError(null);
    setSectorForm({ mode: 'create', points: drawingPoints, anchor });
    setDrawingPoints([]);
    setRedoPoints([]);
  };

  const drawRectangle = (points: Point[], anchor: ScreenRect) => {
    const problem = validateSectorPolygon(points, sectors);
    if (problem) {
      toast.error(problem, { description: 'Drag again to draw another rectangle.' });
      return;
    }
    setFormError(null);
    setSectorForm({ mode: 'create', points, anchor });
  };

  // ---- Sectors ----

  const submitSector = async (values: SectorFormValues) => {
    if (!plantId || !sectorForm) return;
    setFormSaving(true);
    setFormError(null);
    try {
      if (sectorForm.mode === 'create') {
        const created = await track(createSector(plantId, { ...values, points: sectorForm.points, areaM2: 0 }));
        setSectors((prev) => [...prev, created]);
        toast.success(`Sector "${created.name}" created.`);
      } else {
        const sector = sectors.find((s) => s.id === sectorForm.sectorId);
        if (!sector) return closeForms();
        await track(updateSector(sector.id, { ...values, points: sector.points, areaM2: sector.areaM2 }));
        setSectors((prev) => prev.map((s) => (s.id === sector.id ? { ...s, ...values } : s)));
        toast.success(`Sector "${values.name}" saved.`);
      }
      closeForms();
    } catch (error) {
      // The form stays open with everything the user typed and drew
      setFormError(messageOf(error));
      setFormSaving(false);
    }
  };

  // ---- Machines ----

  const placeMachine = (point: Point) => {
    const placement = validateMachinePlacement(point, sectors, machines);
    if ("message" in placement) {
      toast.error(placement.message);
      return;
    }
    setFormError(null);
    setMachineForm({ mode: 'create', position: point, sectorId: placement.sector.id });
  };

  const saveMachinePosition = useCallback(
    async (machine: Machine) => {
      try {
        await track(updateMachineApi(machine.id, machineToInput(machine)));
        setUnsavedMachineIds((ids) => ids.filter((id) => id !== machine.id));
      } catch (error) {
        setUnsavedMachineIds((ids) => (ids.includes(machine.id) ? ids : [...ids, machine.id]));
        toast.error(`Could not save "${machine.name}".`, {
          description: `${messageOf(error)} The new position stays on screen until it is saved.`,
        });
      }
    },
    [track],
  );

  const retryUnsaved = () => {
    machinesRef.current
      .filter((m) => unsavedMachineIds.includes(m.id))
      .forEach((m) => void saveMachinePosition(m));
  };

  const moveMachine = (id: string, position: Point) => {
    const machine = machines.find((m) => m.id === id);
    if (!machine) return;
    const placement = validateMachinePlacement(position, sectors, machines, id);
    if ("message" in placement) {
      toast.error(placement.message, { description: 'The machine went back to where it was.' });
      return;
    }
    const moved = { ...machine, position, sectorId: placement.sector.id };
    setMachines((prev) => prev.map((m) => (m.id === id ? moved : m)));
    void saveMachinePosition(moved);
  };

  const submitMachine = async (values: MachineFormValues) => {
    if (!plantId || !machineForm) return;
    setFormSaving(true);
    setFormError(null);
    try {
      if (machineForm.mode === 'create') {
        const created = await track(
          createMachineApi({
            plantId,
            sectorId: machineForm.sectorId,
            name: values.name,
            model: values.model,
            posX: machineForm.position.x,
            posY: machineForm.position.y,
            status: values.status,
          }),
        );
        setMachines((prev) => [...prev, created]);
        toast.success(`Machine "${created.name}" added.`);
      } else {
        const machine = machines.find((m) => m.id === machineForm.machineId);
        if (!machine) return closeForms();
        const edited: Machine = {
          ...machine,
          name: values.name,
          model: values.model,
          rawStatus: values.status,
          status: normalizeMachineStatus(values.status),
        };
        await track(updateMachineApi(machine.id, machineToInput(edited)));
        setMachines((prev) => prev.map((m) => (m.id === machine.id ? edited : m)));
        // The PUT carried the current position too
        setUnsavedMachineIds((ids) => ids.filter((id) => id !== machine.id));
        toast.success(`Machine "${values.name}" saved.`);
      }
      closeForms();
    } catch (error) {
      setFormError(messageOf(error));
      setFormSaving(false);
    }
  };

  // ---- Edit and delete ----

  const requestEdit = (target: Selection, anchor: ScreenRect) => {
    setSelection(target);
    setFormError(null);
    if (target.type === 'sector') setSectorForm({ mode: 'edit', sectorId: target.id, anchor });
    else setMachineForm({ mode: 'edit', machineId: target.id });
  };

  const requestDelete = (target: Selection) => {
    setSelection(target);
    setDeleteTarget(target);
  };

  const confirmDelete = async () => {
    const target = deleteTarget;
    setDeleteTarget(null);
    if (!target) return;
    if (target.type === 'machine') {
      const machine = machines.find((m) => m.id === target.id);
      if (!machine) return;
      try {
        await track(deleteMachine(machine.id));
        setMachines((prev) => prev.filter((m) => m.id !== machine.id));
        setUnsavedMachineIds((ids) => ids.filter((id) => id !== machine.id));
        setSelection(null);
        toast.success(`Machine "${machine.name}" deleted.`);
      } catch (error) {
        toast.error(`Could not delete machine "${machine.name}".`, { description: messageOf(error) });
      }
      return;
    }
    const sector = sectors.find((s) => s.id === target.id);
    if (!sector) return;
    const cascade = machinesOfSector(sector, machines);
    try {
      // The API removes machines linked by sectorId; older rows without a sector are removed here
      await track(Promise.all(cascade.filter((m) => m.sectorId == null).map((m) => deleteMachine(m.id))));
      await track(deleteSector(sector.id));
      const removed = new Set(cascade.map((m) => m.id));
      setSectors((prev) => prev.filter((s) => s.id !== sector.id));
      setMachines((prev) => prev.filter((m) => !removed.has(m.id)));
      setUnsavedMachineIds((ids) => ids.filter((id) => !removed.has(id)));
      setSelection(null);
      toast.success(
        cascade.length > 0
          ? `Sector "${sector.name}" and ${cascade.length === 1 ? '1 machine' : `${cascade.length} machines`} deleted.`
          : `Sector "${sector.name}" deleted.`,
      );
    } catch (error) {
      toast.error(`Could not delete sector "${sector.name}".`, { description: messageOf(error) });
      void resync();
    }
  };

  // ---- Keyboard ----

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Never steal keys from a form, and leave typing alone everywhere
      if (formOpen || isTypingTarget(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && ((key === 'z' && e.shiftKey) || key === 'y')) {
        e.preventDefault();
        redoPoint();
        return;
      }
      if (mod && key === 'z') {
        e.preventDefault();
        undoPoint();
        return;
      }
      if (mod || e.altKey) return;
      if (key === 'v') changeTool('select');
      else if (key === 'd') changeTool('polygon');
      else if (key === 's') changeTool('rectangle');
      else if (key === 'm') changeTool('machine');
      else if (key === 'g') setGridEnabled((g) => !g);
      else if (key === 'escape') {
        if (drawingPoints.length > 0) {
          setDrawingPoints([]);
          setRedoPoints([]);
        } else if (tool !== 'select') changeTool('select');
        else setSelection(null);
      } else if (key === 'backspace' && drawingPoints.length > 0) {
        e.preventDefault();
        undoPoint();
      } else if ((key === 'delete' || key === 'backspace') && selection) {
        e.preventDefault();
        requestDelete(selection);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  });

  // ---- Render ----

  if (loadState !== 'ready') {
    return (
      <div className="w-screen h-dvh overflow-hidden bg-background">
        <TopNav plantName={plantName} />
        <div className="h-full flex items-center justify-center px-4">
          {loadState === 'loading' ? (
            <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 size={16} className="animate-spin" aria-hidden="true" />
              Loading floor plan…
            </p>
          ) : (
            <div role="alert" className="toolbar-island max-w-sm w-full p-5 flex flex-col gap-3 text-center">
              <AlertCircle size={20} className="mx-auto text-destructive" aria-hidden="true" />
              <h1 className="text-sm font-semibold text-foreground">Could not open this floor plan</h1>
              <p className="text-xs text-muted-foreground">{loadError}</p>
              <div className="flex gap-2 justify-center pt-1">
                <Link
                  to="/plants"
                  className="px-3 py-2 rounded-lg bg-secondary text-foreground text-xs font-medium hover:bg-accent transition-colors"
                >
                  Back to plants
                </Link>
                <button
                  type="button"
                  onClick={() => setReloadKey((k) => k + 1)}
                  className="px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium"
                >
                  Try again
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const editingSector = sectorForm?.mode === 'edit' ? sectors.find((s) => s.id === sectorForm.sectorId) : undefined;
  const editingMachine = machineForm?.mode === 'edit' ? machines.find((m) => m.id === machineForm.machineId) : undefined;
  const machineSectorName = (() => {
    if (!machineForm) return '';
    const sectorId = machineForm.mode === 'create' ? machineForm.sectorId : editingMachine?.sectorId;
    const sector =
      sectors.find((s) => s.id === sectorId) ?? (editingMachine ? findSectorAt(editingMachine.position, sectors) : null);
    return sector?.name || 'No sector';
  })();
  const deleteSectorTarget = deleteTarget?.type === 'sector' ? sectors.find((s) => s.id === deleteTarget.id) : undefined;
  const deleteMachineTarget = deleteTarget?.type === 'machine' ? machines.find((m) => m.id === deleteTarget.id) : undefined;

  return (
    <div className="w-screen h-dvh overflow-hidden bg-background">
      <Canvas
        tool={tool}
        gridEnabled={gridEnabled}
        sectors={sectors}
        machines={machines}
        selection={selection}
        drawingPoints={drawingPoints}
        draftSector={sectorForm?.mode === 'create' ? sectorForm.points : null}
        draftMachine={machineForm?.mode === 'create' ? machineForm.position : null}
        unsavedMachineIds={unsavedMachineIds}
        interactionLocked={formOpen}
        onSelect={setSelection}
        onAddPoint={addPoint}
        onClosePolygon={closePolygon}
        onDrawRectangle={drawRectangle}
        onPlaceMachine={placeMachine}
        onMoveMachine={moveMachine}
        onEdit={requestEdit}
        onDelete={requestDelete}
      />
      <TopNav plantName={plantName} openAlerts={openAlerts} />

      <div
        role="status"
        aria-live="polite"
        className="fixed top-14 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 text-xs font-medium"
      >
        {pending > 0 ? (
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <Loader2 size={12} className="animate-spin" aria-hidden="true" />
            Saving…
          </span>
        ) : unsavedMachineIds.length > 0 ? (
          <span className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-destructive/10 text-destructive">
            <AlertCircle size={12} aria-hidden="true" />
            {unsavedMachineIds.length === 1 ? '1 change not saved' : `${unsavedMachineIds.length} changes not saved`}
            <button
              type="button"
              onClick={retryUnsaved}
              className="flex items-center gap-1 underline underline-offset-2 hover:no-underline"
            >
              <RotateCw size={11} aria-hidden="true" />
              Retry
            </button>
          </span>
        ) : (
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <Check size={12} aria-hidden="true" />
            All changes saved
          </span>
        )}
      </div>

      <LeftToolbar
        activeTool={tool}
        onToolChange={changeTool}
        gridEnabled={gridEnabled}
        onToggleGrid={() => setGridEnabled((g) => !g)}
        onUndo={undoPoint}
        onRedo={redoPoint}
        canUndo={drawingPoints.length > 0}
        canRedo={tool === 'polygon' && redoPoints.length > 0}
      />
      <DashboardPanel machines={machines} plantId={plantId ?? ''} />

      {sectorForm && (
        <SectorModal
          key={sectorForm.mode === 'edit' ? sectorForm.sectorId : 'new'}
          anchor={sectorForm.anchor}
          mode={sectorForm.mode}
          initial={editingSector ? { name: editingSector.name, color: editingSector.color, type: editingSector.type } : undefined}
          saving={formSaving}
          error={formError}
          takenNames={lowerNames(sectors, editingSector?.id)}
          onSubmit={submitSector}
          onCancel={closeForms}
        />
      )}

      {machineForm && (
        <MachineModal
          key={machineForm.mode === 'edit' ? machineForm.machineId : 'new'}
          isOpen
          mode={machineForm.mode}
          sectorName={machineSectorName}
          initial={
            editingMachine
              ? { name: editingMachine.name, model: editingMachine.model, status: editingMachine.rawStatus }
              : undefined
          }
          saving={formSaving}
          error={formError}
          takenNames={lowerNames(machines, editingMachine?.id)}
          onSubmit={submitMachine}
          onCancel={closeForms}
        />
      )}

      {deleteTarget && (deleteSectorTarget || deleteMachineTarget) && (
        <DeleteConfirmModal
          isOpen
          onClose={() => setDeleteTarget(null)}
          onConfirm={confirmDelete}
          itemName={(deleteSectorTarget ?? deleteMachineTarget)?.name ?? ''}
          itemType={deleteTarget.type}
          cascadeNames={deleteSectorTarget ? machinesOfSector(deleteSectorTarget, machines).map((m) => m.name) : []}
        />
      )}
    </div>
  );
};

export default BlueprintPage;
