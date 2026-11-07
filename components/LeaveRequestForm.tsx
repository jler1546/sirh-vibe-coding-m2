import React, { useState, useEffect } from 'react';
import { LeaveType, LeaveBalance } from '../types/timeOff';

interface LeaveRequestFormProps {
  balance: LeaveBalance;
  onSubmit: (formData: any) => void;
  onCancel: () => void;
}

// Jours fériés français (exemples pour 2026/2027)
const FRENCH_HOLIDAYS_2026 = [
  '2026-01-01', // Jour de l'an
  '2026-04-06', // Lundi de Pâques
  '2026-05-01', // Fête du Travail
  '2026-05-08', // Victoire 1945
  '2026-05-14', // Ascension
  '2026-05-25', // Lundi de Pentecôte
  '2026-07-14', // Fête Nationale
  '2026-08-15', // Assomption
  '2026-11-01', // Toussaint
  '2026-11-11', // Armistice 1918
  '2026-12-25', // Noël
];

export const LeaveRequestForm: React.FC<LeaveRequestFormProps> = ({ balance, onSubmit, onCancel }) => {
  const [type, setType] = useState<LeaveType>('CP');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [startHalfDay, setStartHalfDay] = useState(false); // Début l'après-midi
  const [endHalfDay, setEndHalfDay] = useState(false);     // Fin le matin
  const [comment, setComment] = useState('');
  const [calculatedDays, setCalculatedDays] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Moteur de calcul automatique des jours ouvrés
  useEffect(() => {
    if (!startDate || !endDate) {
      setCalculatedDays(0);
      setErrorMsg(null);
      return;
    }

    const start = new Date(startDate);
    const end = new Date(endDate);

    if (end < start) {
      setErrorMsg('La date de fin ne peut pas être antérieure à la date de début.');
      setCalculatedDays(0);
      return;
    }

    let count = 0;
    const curDate = new Date(start);

    while (curDate <= end) {
      const dayOfWeek = curDate.getDay();
      const dateStr = curDate.toISOString().split('T')[0];

      // Exclure les week-ends (0 = Dimanche, 6 = Samedi) et les jours fériés
      const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
      const isHoliday = FRENCH_HOLIDAYS_2026.includes(dateStr);

      if (!isWeekend && !isHoliday) {
        count++;
      }
      curDate.setDate(curDate.getDate() + 1);
    }

    // Déduction des demi-journées
    if (count > 0) {
      if (startHalfDay) count -= 0.5;
      if (endHalfDay) count -= 0.5;
    }

    count = Math.max(0, count);
    setCalculatedDays(count);

    // Contrôle du solde disponible
    if (type === 'CP' && count > balance.cpRemaining) {
      setErrorMsg(`Solde CP insuffisant ! Demandé: ${count}j, Disponible: ${balance.cpRemaining}j.`);
    } else if (type === 'RTT' && count > balance.rttRemaining) {
      setErrorMsg(`Solde RTT insuffisant ! Demandé: ${count}j, Disponible: ${balance.rttRemaining}j.`);
    } else {
      setErrorMsg(null);
    }
  }, [startDate, endDate, startHalfDay, endHalfDay, type, balance]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (errorMsg || calculatedDays <= 0) return;

    onSubmit({
      type_absence: type,
      date_debut: startDate,
      date_fin: endDate,
      demi_journee_debut: startHalfDay,
      demi_journee_fin: endHalfDay,
      nb_jours_ouvres: calculatedDays,
      motif: comment,
    });
  };

  return (
    <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-lg max-w-2xl mx-auto">
      <h2 className="text-xl font-bold text-gray-900 mb-4">Nouvelle demande d'absence / télétravail</h2>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Type de demande */}
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1">Type d'absence</label>
          <select
            value={type}
            onChange={(e) => setType(e.target.value as LeaveType)}
            className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
          >
            <option value="CP">Congés Payés (CP)</option>
            <option value="RTT">RTT</option>
            <option value="TELETRAVAIL_REGULIER">Télétravail Régulier</option>
            <option value="TELETRAVAIL_EXCEP">Télétravail Exceptionnel</option>
            <option value="MALADIE">Arrêt Maladie</option>
            <option value="CONGE_EXCEP">Congé Exceptionnel (Mariage, Naissance...)</option>
            <option value="SANS_SOLDE">Absence sans solde</option>
          </select>
        </div>

        {/* Dates */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Date de début</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              required
            />
            <label className="flex items-center mt-2 text-sm text-gray-600">
              <input
                type="checkbox"
                checked={startHalfDay}
                onChange={(e) => setStartHalfDay(e.target.checked)}
                className="mr-2 rounded text-blue-600"
              />
              Début l'après-midi (-0.5j)
            </label>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Date de fin</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              required
            />
            <label className="flex items-center mt-2 text-sm text-gray-600">
              <input
                type="checkbox"
                checked={endHalfDay}
                onChange={(e) => setEndHalfDay(e.target.checked)}
                className="mr-2 rounded text-blue-600"
              />
              Fin le matin (-0.5j)
            </label>
          </div>
        </div>

        {/* Zone de calcul dynamique des jours */}
        <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 flex justify-between items-center">
          <div>
            <span className="text-sm font-medium text-gray-600">Durée calculée :</span>
            <span className="ml-2 text-xl font-bold text-blue-700">{calculatedDays} jour(s) ouvré(s)</span>
          </div>
          {type === 'CP' && (
            <span className="text-xs text-gray-500">
              Solde après validation : <b>{balance.cpRemaining - calculatedDays}j</b>
            </span>
          )}
          {type === 'RTT' && (
            <span className="text-xs text-gray-500">
              Solde après validation : <b>{balance.rttRemaining - calculatedDays}j</b>
            </span>
          )}
        </div>

        {/* Message d'erreur / Avertissement */}
        {errorMsg && (
          <div className="p-3 bg-red-50 text-red-700 text-sm rounded-lg border border-red-200">
            ⚠️ {errorMsg}
          </div>
        )}

        {/* Zone de commentaire / Motif */}
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1">
            Commentaire / Motif <span className="text-gray-400 font-normal">(Optionnel pour CP/RTT, recommandé pour Télétravail)</span>
          </label>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Ex: Demande pour congés d'été, raison médicale, intervention à domicile..."
            rows={3}
            className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-sm"
          />
        </div>

        {/* Actions */}
        <div className="flex justify-end space-x-3 pt-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={calculatedDays <= 0 || !!errorMsg}
            className={`px-5 py-2 text-sm font-medium text-white rounded-lg transition ${
              calculatedDays <= 0 || !!errorMsg
                ? 'bg-gray-300 cursor-not-allowed'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            Soumettre la demande
          </button>
        </div>
      </form>
    </div>
  );
};
