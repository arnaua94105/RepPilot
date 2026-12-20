import { getDatabase } from '@netlify/database';
import servidor from '../servidor.js';

// La conexión se abre la primera vez que hace falta: la demo no gasta base de datos.
let pool; const db = () => pool ||= getDatabase().pool;
const lazy = { query: (...a) => db().query(...a), connect: () => db().connect(), end: async () => pool?.end() };
let made; export const app = () => made ||= servidor.create({ ...servidor.config(process.env, true), db: lazy });
