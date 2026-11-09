import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

export const storageDirectory = fileURLToPath(new URL(process.env.SYNAPSE_ADP_DEMO === '1' ? './data/.adp-demo/' : './data/', import.meta.url));
export const dataFile = resolve(storageDirectory, '.core-roster.json');
export const runtimeDirectory = resolve(storageDirectory, '.core-runtime');
export const emptyData = { services: {}, collaborateurs: [] };
