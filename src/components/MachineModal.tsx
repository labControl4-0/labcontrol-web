import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { EDITABLE_STATUSES, MACHINE_STATUS_LABEL, normalizeMachineStatus } from '@/lib/machineStatus';

export interface MachineFormValues {
  name: string;
  model: string;
  // Raw value saved to the API
  status: string;
}

interface MachineModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  sectorName: string;
  initial?: MachineFormValues;
  saving: boolean;
  error: string | null;
  // Names already used by other machines of the plant (lower case)
  takenNames: string[];
  onSubmit: (values: MachineFormValues) => void;
  onCancel: () => void;
}

const KEEP_CURRENT = '__keep__';

const MachineModal = ({ isOpen, mode, sectorName, initial, saving, error, takenNames, onSubmit, onCancel }: MachineModalProps) => {
  const [name, setName] = useState(initial?.name ?? '');
  const [model, setModel] = useState(initial?.model ?? '');
  // A status the form does not know (e.g. "calibrating" from telemetry) is kept unless the user picks another
  const initialKnown = initial ? normalizeMachineStatus(initial.status) : 'active';
  const [status, setStatus] = useState(
    initial && (initialKnown === 'unknown' || initial.status !== initialKnown) ? KEEP_CURRENT : initialKnown,
  );

  const trimmed = name.trim();
  const duplicate = trimmed !== '' && takenNames.includes(trimmed.toLowerCase());
  const nameError = duplicate ? `A machine named "${trimmed}" already exists in this plant.` : null;
  const canSubmit = trimmed !== '' && !duplicate && !saving;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    onSubmit({
      name: trimmed,
      model: model.trim(),
      status: status === KEEP_CURRENT ? initial?.status ?? '' : status,
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !saving && onCancel()}>
      <DialogContent translate="no" onEscapeKeyDown={(e) => saving && e.preventDefault()}>
        <form onSubmit={handleSubmit} noValidate>
          <DialogHeader>
            <DialogTitle>{mode === 'create' ? 'Add machine' : 'Edit machine'}</DialogTitle>
            <DialogDescription>Sector: {sectorName}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-x-4 gap-y-1">
              <Label htmlFor="machine-name" className="text-right">
                Name
              </Label>
              <Input
                id="machine-name"
                autoFocus
                value={name}
                maxLength={60}
                onChange={(e) => setName(e.target.value)}
                aria-invalid={nameError ? true : undefined}
                aria-describedby={nameError ? 'machine-name-error' : undefined}
                className="col-span-3"
              />
              {nameError && (
                <p id="machine-name-error" className="col-start-2 col-span-3 text-xs text-destructive">
                  {nameError}
                </p>
              )}
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="machine-model" className="text-right">
                Model
              </Label>
              <Input
                id="machine-model"
                value={model}
                maxLength={60}
                onChange={(e) => setModel(e.target.value)}
                className="col-span-3"
              />
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="machine-status" className="text-right">
                Status
              </Label>
              <Select onValueChange={setStatus} value={status}>
                <SelectTrigger id="machine-status" className="col-span-3">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  {status === KEEP_CURRENT && (
                    <SelectItem value={KEEP_CURRENT}>Keep current ({initial?.status || 'empty'})</SelectItem>
                  )}
                  {EDITABLE_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {MACHINE_STATUS_LABEL[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {error && (
              <p role="alert" className="text-xs text-destructive bg-destructive/10 rounded-lg px-3 py-2">
                {error} Your changes are kept; try again.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default MachineModal;
