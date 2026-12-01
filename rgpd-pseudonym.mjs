// Code pseudonyme stable d'une fiche (ex. « Profil 77F168 ») : même calcul que lors de l'anonymisation.
// Sert au journal pour désigner une fiche archivée, anonymisée ou supprimée sans jamais afficher son nom.
import { createHash } from 'node:crypto';
export const pseudonymCode = id => createHash('sha256').update(String(id)).digest('hex').slice(0, 6).toUpperCase();
export const pseudonymOf = id => `Profil ${pseudonymCode(id)}`;
