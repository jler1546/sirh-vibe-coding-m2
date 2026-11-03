import { fileURLToPath } from 'node:url';

export const dataFile = fileURLToPath(new URL('./data/.core-roster.json', import.meta.url));
export const runtimeDirectory = fileURLToPath(new URL('./data/.core-runtime/', import.meta.url));
export const emptyData = { services: {}, collaborateurs: [] };
