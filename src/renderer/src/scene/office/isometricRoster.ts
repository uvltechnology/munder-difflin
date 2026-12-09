import employees from './employeeIsometricLayouts.json';
import { CEO_ISOMETRIC_CHARACTER, CEO_ISOMETRIC_SHEET } from './ceoIsometricLayout';

export interface IsometricViewRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface IsometricFrameLayout {
  width: number;
  height: number;
  views: Record<'southeast' | 'southwest' | 'northeast' | 'northwest', IsometricViewRect>;
}

export interface IsometricSheetLayout extends IsometricFrameLayout {
  name: string;
  asset: string;
}

/** Shared crop/identity data only: portraits do not pull in the Pixi renderer. */
export const ISOMETRIC_SHEETS: Readonly<Record<string, IsometricSheetLayout>> = {
  ...employees,
  [CEO_ISOMETRIC_CHARACTER]: { ...CEO_ISOMETRIC_SHEET, name: 'Setsuna', asset: 'setsuna-isometric-v1.png' }
};
