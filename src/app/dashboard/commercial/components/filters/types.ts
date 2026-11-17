// src/app/dashboard/commercial/components/filters/types.ts

export type PanneauSituation = 
  | 'tous' 
  | 'libre' 
  | 'occupe' 
  | 'reserve' 
  | 'en_panne';

export type FaceSituation =
  | 'tous'
  | 'occupee'
  | 'reservee'
  | 'libre'
  | 'en_panne';

export interface PanneauFiltersState {
  search: string;
  situation: PanneauSituation;
  faceSituation: string;
  echeanceActive: boolean;
  echeanceDebut: string;
  echeanceFin: string;
}

export const DEFAULT_FILTERS: PanneauFiltersState = {
  search: '',
  situation: 'tous',
  faceSituation: 'tous',
  echeanceActive: false,
  echeanceDebut: '',
  echeanceFin: '',
};

export const COLORS = {
  libre: '#10b981',
  reserve: '#f59e0b',
  occupe: '#3b82f6',
  en_panne: '#ef4444',
};