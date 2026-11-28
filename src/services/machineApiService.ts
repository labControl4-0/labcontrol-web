import { Machine } from '@/types/editor';
import { api } from './apiClient';

// Shape returned by /api/machines; the editor uses `position` instead of posX/posY
interface MachineResponse {
  id: string;
  name: string;
  status: Machine['status'];
  posX: number;
  posY: number;
}

const toEditorMachine = (machine: MachineResponse): Machine => ({
  id: machine.id,
  name: machine.name,
  status: machine.status,
  position: { x: machine.posX, y: machine.posY },
});

export const createMachineApi = async (machineData: {
  plantId: string;
  sectorId: string | null;
  name: string;
  model: string;
  posX: number;
  posY: number;
  status: 'active' | 'warning' | 'error';
}): Promise<Machine> => {
  const createdMachine = await api.post<MachineResponse>('/machines', machineData);
  return toEditorMachine(createdMachine);
};

export const getMachinesByPlant = async (plantId: string): Promise<Machine[]> => {
  const machines = await api.get<MachineResponse[]>(`/machines/plant/${plantId}`);
  return machines.map(toEditorMachine);
};

export const deleteMachine = (id: string): Promise<void> => api.delete(`/machines/${id}`);
