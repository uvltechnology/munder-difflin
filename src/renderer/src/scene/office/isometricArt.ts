import art0 from '@/assets/logica-roster/sumeragi-isometric-v1.png';
import art1 from '@/assets/logica-roster/lockon-isometric-v1.png';
import art2 from '@/assets/logica-roster/louise-isometric-v1.png';
import art3 from '@/assets/logica-roster/ian-isometric-v1.png';
import art4 from '@/assets/logica-roster/feldt-isometric-v1.png';
import art5 from '@/assets/logica-roster/tieria-isometric-v1.png';
import art6 from '@/assets/logica-roster/aeolia-isometric-v1.png';
import art7 from '@/assets/logica-roster/mileina-isometric-v1.png';
import art8 from '@/assets/logica-roster/lichty-isometric-v1.png';
import art9 from '@/assets/logica-roster/wang-liu-mei-isometric-v1.png';
import art10 from '@/assets/logica-roster/marina-isometric-v1.png';
import art11 from '@/assets/logica-roster/graham-isometric-v1.png';
import setsuna from '@/assets/logica-roster/setsuna-isometric-v1.png';
import { ISOMETRIC_SHEETS, type IsometricSheetLayout } from './isometricRoster';

const images: Readonly<Record<string, string>> = {
  'custom:logica-office-manager': art0,
  'custom:logica-sales-assistant': art1,
  'custom:logica-production-coordinator': art2,
  'custom:logica-ian': art3,
  'custom:logica-feldt': art4,
  'custom:logica-tieria': art5,
  'custom:logica-aeolia': art6,
  'custom:logica-mileina': art7,
  'custom:logica-lichty': art8,
  'custom:logica-wang-liu-mei': art9,
  'custom:logica-marina': art10,
  'custom:logica-graham': art11,
  'custom:logica-setsuna': setsuna
};

export function getIsometricArt(character: string): { sheet: IsometricSheetLayout; url: string } | undefined {
  const sheet = ISOMETRIC_SHEETS[character];
  const url = images[character];
  return sheet && url ? { sheet, url } : undefined;
}
