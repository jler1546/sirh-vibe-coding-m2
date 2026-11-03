export function createOrganization(employees) {
  const byId = new Map(employees.map(person => [person.id, person]));
  const children = id => employees.filter(person => person.id_manager === id && person.id !== id)
    .sort((a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr'));
  const parent = id => {
    const person = byId.get(id);
    return person && person.id_manager !== id ? byId.get(person.id_manager) : undefined;
  };
  const initial = id => {
    const person = byId.get(id) || employees[0];
    return { root: person ? (parent(person.id)?.id || person.id) : null, expanded: new Set(person ? [person.id, parent(person.id)?.id].filter(Boolean) : []) };
  };
  return { byId, children, parent, initial };
}
