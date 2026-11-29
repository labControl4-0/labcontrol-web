// Shape returned by /api/machines
export interface Machine {
  id: string;
  plantId?: string;
  sectorId?: string | null;
  name: string;
  model?: string | null;
  posX: number;
  posY: number;
  status: string;
}
