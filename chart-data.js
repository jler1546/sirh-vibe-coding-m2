// Données des graphiques : chaque carte de graphique peut exposer ses chiffres et les télécharger
// en Excel (bouton « Données » dans le titre). Les graphiques remplacent ainsi les tableaux bruts
// sans perdre l'accès aux valeurs.
import { buildXlsx } from './xlsx-writer.js';

const downloadIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14"/></svg>';
const slug = text => String(text).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();

/**
 * Associe des données au graphique contenu dans `element` (ou sa carte la plus proche).
 * columns : [{ label, type?: 'number' | 'date' }] ; rows : tableaux de valeurs.
 */
export function setChartData(element, { title, columns, rows, note = '' }) {
  const card = element?.closest?.('.chart-card') || element;
  if (!card) return;
  card.chartData = { title, columns, rows, note };
  let button = card.querySelector(':scope > h3 .chart-data-button');
  if (!button) {
    const heading = card.querySelector(':scope > h3');
    if (!heading) return;
    heading.classList.add('chart-card-heading');
    button = document.createElement('button');
    button.type = 'button';button.className = 'chart-data-button';
    button.innerHTML = `${downloadIcon}<span>Données</span>`;
    button.onclick = event => { event.stopPropagation();downloadChartData(card); };
    heading.append(button);
  }
  button.disabled = !rows.length;
  button.setAttribute('aria-label', `Télécharger les données du graphique « ${title} » (Excel)`);
}

export function downloadChartData(card) {
  const data = card?.chartData;
  if (!data?.rows.length) return;
  const sheets = [{ name: data.title.slice(0, 31), columns: data.columns, rows: data.rows }];
  if (data.note) sheets.push({ name: 'Notes', filter: false, columns: [{ label: 'Note' }], rows: [[data.note]] });
  const url = URL.createObjectURL(buildXlsx(sheets)), link = document.createElement('a');
  link.href = url;link.download = `Synapse360-${slug(data.title)}.xlsx`;
  document.body.append(link);link.click();link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
