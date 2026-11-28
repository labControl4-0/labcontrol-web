import { Machine } from '@/types/editor';
import { Machine as MachineResponse } from '@/interfaces/Machine';
import { normalizeMachineStatus } from '@/lib/machineStatus';
import { api } from './apiClient';

// The editor uses `position` instead of posX/posY and keeps every field the API
// needs back on PUT (model, sector, raw status), so an edit never erases data
const toEditorMachine = (machine: MachineResponse): Machine => ({
  id: machine.id,
  name: machine.name,
  model: machine.model ?? '',
  sectorId: machine.sectorId ?? null,
  position: { x: machine.posX, y: machine.posY },
  status: normalizeMachineStatus(machine.status),
  rawStatus: machine.status ?? '',
});

export interface MachineInput {
  sectorId: string | null;
  name: string;
  model: string;
  posX: number;
  posY: number;
  status: string;
}

export const createMachineApi = async (machineData: MachineInput & { plantId: string }): Promise<Machine> => {
  const createdMachine = await api.post<MachineResponse>('/machines', machineData);
  return toEditorMachine(createdMachine);
};

export const getMachinesByPlant = async (plantId: string): Promise<Machine[]> => {
  const machines = await api.get<MachineResponse[]>(`/machines/plant/${plantId}`);
  return machines.map(toEditorMachine);
};

// PUT replaces the whole machine: always send every field
export const updateMachineApi = (id: string, machineData: MachineInput): Promise<void> =>
  api.put(`/machines/${id}`, machineData);

export const machineToInput = (machine: Machine): MachineInput => ({
  sectorId: machine.sectorId,
  name: machine.name,
  model: machine.model,
  posX: machine.position.x,
  posY: machine.position.y,
  status: machine.rawStatus,
});

export const deleteMachine = (id: string): Promise<void> => api.delete(`/machines/${id}`);
