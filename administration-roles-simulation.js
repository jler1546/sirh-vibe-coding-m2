import { matrix } from './administration-roles-matrix.js';

export const roleLabels = ['Collaborateur', 'Manager', 'Administrateur RH', 'COMEX', 'Administrateur SIRH'];
export const rights = Object.entries(matrix).flatMap(([module, rows]) =>
  rows.map(([name, ...scopes]) => ({ module, name: name.replace(' **[sensible]**', ''), scopes }))
);
export const demoPeople = [
  { name: 'Camille Martin', roles: [0, 1], team: ['Lou Bernard', 'Noé Petit'] },
  { name: 'Léa Dubois', roles: [0, 3], team: [] },
  { name: 'Nina Laurent', roles: [0, 4], team: [] },
  { name: 'Alex Moreau', roles: [0], team: [] },
  { name: 'Sacha Robert', roles: [], team: [], activation: '01/12/2026' }
];

export function simulateRight(person, right, managerScope = 'Équipe') {
  const inherited = index => index === 1 && right.name === 'Matrice 9-box' ? managerScope : right.scopes[index];
  const grants = person.roles.flatMap(index => {
    const scope = inherited(index);
    return scope === '—' || scope === 'Auto' ? [] : [{ scope, role: roleLabels[index], team: scope === 'Équipe' ? person.team : [] }];
  });
  const grantors = roleLabels.filter((_, index) => !['—', 'Auto'].includes(inherited(index)));
  return { grants, grantors, activation: person.activation };
}
