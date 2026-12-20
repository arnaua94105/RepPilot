// Repaso diario. Netlify corta a los 30 segundos: se deja de empezar trabajo a los 15 y el resto queda para mañana.
import { app } from '../app.mjs';
export default () => app().sweep(15000);
export const config = { schedule: '0 4 * * *' };
