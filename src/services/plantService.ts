import { Plant } from '../interfaces/Plant';
import { api } from './apiClient';

interface PlantInput {
  name: string;
  description?: string;
  scale: number;
  widthUnits: number;
  heightUnits: number;
}

export const getPlants = (): Promise<Plant[]> => api.get<Plant[]>('/plants');

export const getPlantById = (plantId: string): Promise<Plant> => api.get<Plant>(`/plants/${plantId}`);

export const createPlant = (plantData: PlantInput): Promise<Plant> => api.post<Plant>('/plants', plantData);

export const updatePlant = async (plantId: string, plantData: PlantInput): Promise<void> => {
  await api.put(`/plants/${plantId}`, plantData);
};

export const deletePlant = (plantId: string): Promise<void> => api.delete(`/plants/${plantId}`);
