import { Sector } from '../interfaces/Sector';
import { api } from './apiClient';

// The API stores the polygon as a JSON string; the editor also gets it parsed as `points`
const withPoints = (sector: Sector) => ({ ...sector, points: JSON.parse(sector.pointsJson) });

export const getSectorsByPlant = async (plantId: string): Promise<Sector[]> => {
  const sectors = await api.get<Sector[]>(`/sectors/plant/${plantId}`);
  return sectors.map(withPoints);
};

export interface CreateSectorDto {
  plantId: string;
  name: string;
  type: string;
  color: string;
  points: { x: number; y: number }[];
}

export const createSector = async (sectorData: CreateSectorDto): Promise<Sector> => {
  const payload = {
    ...sectorData,
    points: sectorData.points.map(p => ({ X: p.x, Y: p.y })),
    areaM2: 0,
  };

  const createdSector = await api.post<Sector>('/sectors', payload);
  return withPoints(createdSector);
};

export const deleteSector = (sectorId: string): Promise<void> => api.delete(`/sectors/${sectorId}`);
