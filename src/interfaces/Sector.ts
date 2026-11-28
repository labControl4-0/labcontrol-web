// Shape returned by /api/sectors
export interface Sector {
  id: string;
  plantId?: string;
  name: string;
  type?: string;
  color: string;
  pointsJson: string;
  areaM2?: number | null;
}
