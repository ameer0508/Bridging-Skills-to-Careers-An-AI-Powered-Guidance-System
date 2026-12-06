/**
 * The Aurora lab-style class names (design/aurora/labStyles) drawn in the sb look, so panels
 * shared with the core pages can switch by changing one import.
 */
import { buttonClass, cardClass, focusRing, inputClass } from './styles';

export { errorText, formatDate, formatDateTime } from '../aurora/labStyles';

export const panelClass = `${cardClass} p-5 sm:p-6 space-y-5`;
export const fieldClass = `${inputClass} disabled:opacity-60`;
export const labelClass = 'text-xs font-semibold text-sb-muted';
export const primaryButton = buttonClass('primary', 'md');
export const quietButton = buttonClass('secondary', 'md');
export { focusRing };
