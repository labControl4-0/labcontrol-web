import { PlantVersion } from '../interfaces/PlantVersion';
import { api } from './apiClient';

// The API has no versions endpoint yet (see WEB-04): this keeps the current call to /plants/{id}
export const getPlantVersions = (plantId: string): Promise<PlantVersion[]> =>
  api.get<PlantVersion[]>(`/plants/${plantId}`);
