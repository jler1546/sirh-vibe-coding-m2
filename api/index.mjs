// Point d'entrée Vercel : chaque requête est confiée au même traitement que le serveur local (server.mjs).
// vercel.json renvoie toutes les adresses ici ; Vercel ne publie aucun fichier du dépôt directement,
// ce qui garde privés les dossiers data/, gta/ et les fichiers cachés, bloqués par server.mjs.
import { handleRequest } from '../server.mjs';

export default function handler(req, res) {
  // L'adresse d'origine est transmise dans __path par la réécriture de vercel.json.
  const url = new URL(req.url, 'http://localhost');
  const original = url.searchParams.get('__path');
  if (original !== null) {
    url.searchParams.delete('__path');
    const query = url.searchParams.toString();
    req.url = (original.startsWith('/') ? original : '/' + original) + (query ? '?' + query : '');
  }
  return handleRequest(req, res);
}
