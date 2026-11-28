import { Sector as SectorResponse } from '../interfaces/Sector';
import { Sector, SectorType, SECTOR_TYPES, Point } from '@/types/editor';
import { api } from './apiClient';

// The API stores the polygon as a JSON string of { X, Y } (older rows may use x/y)
const parsePoints = (pointsJson: string): Point[] => {
  try {
    const raw = JSON.parse(pointsJson) as { X?: number; Y?: number; x?: number; y?: number }[];
    if (!Array.isArray(raw)) return [];
    return raw
      .map((p) => ({ x: Number(p.X ?? p.x), y: Number(p.Y ?? p.y) }))
      .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  } catch {
    return [];
  }
};

const toSectorType = (type: string | undefined): SectorType =>
  SECTOR_TYPES.includes(type as SectorType) ? (type as SectorType) : 'custom';

const toEditorSector = (sector: SectorResponse): Sector => ({
  id: sector.id,
  plantId: sector.plantId ?? '',
  name: sector.name,
  color: sector.color,
  type: toSectorType(sector.type),
  points: parsePoints(sector.pointsJson),
  areaM2: sector.areaM2 ?? 0,
});

const toApiPoints = (points: Point[]) => points.map((p) => ({ X: p.x, Y: p.y }));

export const getSectorsByPlant = async (plantId: string): Promise<Sector[]> => {
  const sectors = await api.get<SectorResponse[]>(`/sectors/plant/${plantId}`);
  return sectors.map(toEditorSector);
};

export interface SectorInput {
  name: string;
  type: SectorType;
  color: string;
  points: Point[];
  areaM2: number;
}

export const createSector = async (plantId: string, sectorData: SectorInput): Promise<Sector> => {
  const createdSector = await api.post<SectorResponse>('/sectors', {
    plantId,
    ...sectorData,
    points: toApiPoints(sectorData.points),
  });
  return toEditorSector(createdSector);
};

// PUT replaces the whole sector: always send every field
export const updateSector = (sectorId: string, sectorData: SectorInput): Promise<void> =>
  api.put(`/sectors/${sectorId}`, { ...sectorData, points: toApiPoints(sectorData.points) });

export const deleteSector = (sectorId: string): Promise<void> => api.delete(`/sectors/${sectorId}`);
