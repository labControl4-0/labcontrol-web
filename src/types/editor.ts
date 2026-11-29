import type { MachineStatus } from '@/lib/machineStatus';
import type { Point } from '@/lib/geometry';

export type { Point };

export interface Sector {
  id: string;
  plantId: string;
  name: string;
  color: string;
  type: SectorType;
  points: Point[];
  // Kept as the API sent it so an edit never overwrites it
  areaM2: number;
}

export type SectorType = 'laboratory' | 'industrial' | 'corridor' | 'storage' | 'custom';

export const SECTOR_TYPES: SectorType[] = ['laboratory', 'industrial', 'corridor', 'storage', 'custom'];

export interface Machine {
  id: string;
  name: string;
  model: string;
  sectorId: string | null;
  position: Point;
  // Normalized for display; rawStatus keeps the API value so editing other fields never rewrites it
  status: MachineStatus;
  rawStatus: string;
}

// polygon = sector of any shape, corner by corner; rectangle = rectangular sector by dragging
export type Tool = 'select' | 'polygon' | 'rectangle' | 'machine';

export type Selection = { type: 'sector' | 'machine'; id: string };
