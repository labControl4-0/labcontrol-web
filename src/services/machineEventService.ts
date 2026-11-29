import type { MachineEvent, MachineMetricReading } from '@/interfaces/MachineEvent';
import type { Machine } from '@/types/editor';
import { api } from './apiClient';

// The same routes the mobile app uses, so both show and resolve the same event (same id)
export const getEventsByMachine = (machineId: string) => api.get<MachineEvent[]>(`/machine-events/machine/${machineId}`);

export const resolveEvent = (eventId: string) => api.patch<MachineEvent>(`/machine-events/${eventId}/resolve`);

export const getMetricsByMachine = (machineId: string) =>
  api.get<MachineMetricReading[]>(`/machine-metrics/machine/${machineId}`);

export interface PlantEvents {
  events: MachineEvent[];
  // Machines whose events could not be read; the rest of the list is still shown
  failedMachines: Machine[];
}

// The API lists events per machine only: read every machine of the plant in parallel
export const getPlantEvents = async (machines: Machine[]): Promise<PlantEvents> => {
  const results = await Promise.allSettled(machines.map((machine) => getEventsByMachine(machine.id)));
  const events: MachineEvent[] = [];
  const failedMachines: Machine[] = [];
  results.forEach((result, index) => {
    if (result.status === 'fulfilled') events.push(...result.value);
    else failedMachines.push(machines[index]);
  });
  // Every machine failed: surface the first error instead of an empty list that looks like "no alerts"
  if (machines.length > 0 && failedMachines.length === machines.length) {
    const first = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
    throw first?.reason ?? new Error('Could not load the alerts.');
  }
  return { events, failedMachines };
};
