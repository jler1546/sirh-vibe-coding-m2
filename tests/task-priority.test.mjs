// Priorités des tâches communes à la cloche et à la tuile « Mes tâches » de l'Accueil.
import test from 'node:test';
import assert from 'node:assert/strict';
import { taskPriority, withPriority, compareTasks, dueLabel, standardDue, earliest } from '../task-priority.js';

const TODAY = '2026-12-01';

test('trois priorités : à faire (5 jours ou plus), urgent (moins de 5 jours), en retard (échéance dépassée)', () => {
  assert.equal(taskPriority('2026-12-15', TODAY), 'todo', '2 semaines');
  assert.equal(taskPriority('2026-12-06', TODAY), 'todo', 'J-5');
  assert.equal(taskPriority('2026-12-05', TODAY), 'urgent', 'J-4');
  assert.equal(taskPriority('2026-12-01', TODAY), 'urgent', 'jour J');
  assert.equal(taskPriority('2026-11-30', TODAY), 'late', 'J+1');
  assert.equal(taskPriority('', TODAY), 'todo', 'sans échéance');
});

test('délai standard de 2 semaines, plus petite échéance, priorité imposée', () => {
  assert.equal(standardDue('2026-11-20T10:00:00Z'), '2026-12-04');
  assert.equal(earliest(['', '2026-12-10', '2026-12-03']), '2026-12-03');
  assert.equal(withPriority({ dueDate: '2026-12-20', priority: 'late' }, TODAY).priority, 'late');
  assert.equal(withPriority({ dueDate: '2026-12-02T08:00:00Z' }, TODAY).dueDate, '2026-12-02');
});

test('tri : en retard, urgent, à faire, puis échéance la plus proche', () => {
  const tasks = [{ id: 'a', dueDate: '2026-12-20' }, { id: 'b', dueDate: '2026-11-25' }, { id: 'c', dueDate: '2026-12-03' }, { id: 'd' }, { id: 'e', dueDate: '2026-12-10' }]
    .map(t => withPriority(t, TODAY)).sort(compareTasks);
  assert.deepEqual(tasks.map(t => t.id), ['b', 'c', 'e', 'a', 'd']);
});

test('libellés d’échéance', () => {
  assert.equal(dueLabel('2026-11-25', TODAY), 'En retard depuis le 25/11');
  assert.equal(dueLabel('2023-12-06', TODAY), 'En retard depuis le 06/12/2023', 'autre année : année affichée');
  assert.equal(dueLabel('2026-12-01', TODAY), 'À faire aujourd’hui');
  assert.equal(dueLabel('2026-12-03', TODAY), 'Avant le 03/12 (dans 2 jours)');
  assert.equal(dueLabel('2026-12-15', TODAY), 'Avant le 15/12');
});
