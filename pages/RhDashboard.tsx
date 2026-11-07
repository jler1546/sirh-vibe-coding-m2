import React, { useState } from 'react';
import { LeaveRequest } from '../types/timeOff';

const initialCompanyRequests: (LeaveRequest & { collaborateur_nom: string; service: string })[] = [
  {
    id_demande: 'REQ-2026-004',
    id_collaborateur: 1089,
    collaborateur_nom: 'LEMAIRE Julien',
    service: 'IT',
    type_absence: 'CONGE_EXCEP',
    date_debut: '2026-11-25',
    date_fin: '2026-11-27',
    demi_journee_debut: false,
    demi_journee_fin: false,
    nb_jours_ouvres: 3,
    statut: 'EN_ATTENTE_RH',
    motif: 'Naissance - Justificatif transmis',
    date_creation: '2026-11-04',
  },
  {
    id_demande: 'REQ-2026-002',
    id_collaborateur: 1042,
    collaborateur_nom: 'DUBOIS Sophie',
    service: 'RH',
    type_absence: 'TELETRAVAIL_EXCEP',
    date_debut: '2026-11-12',
    date_fin: '2026-11-12',
    demi_journee_debut: false,
    demi_journee_fin: false,
    nb_jours_ouvres: 1,
    statut: 'EN_ATTENTE_MANAGER',
    motif: 'Intervention artisan à domicile',
    date_creation: '2026-11-05',
  },
  {
    id_demande: 'REQ-2026-001',
    id_collaborateur: 1012,
    collaborateur_nom: 'BERNARD Claire',
    service: 'VENTES',
    type_absence: 'CP',
    date_debut: '2026-12-24',
    date_fin: '2026-12-31',
    demi_journee_debut: false,
    demi_journee_fin: false,
    nb_jours_ouvres: 5,
    statut: 'VALIDEE',
    motif: 'Congés de fin d\'année',
    date_creation: '2026-11-01',
  },
];

export const RhDashboard: React.FC = () => {
  const [requests, setRequests] = useState(initialCompanyRequests);
  const [selectedService, setSelectedService] = useState<string>('TOUS');

  const handleRhValidation = (id: string, newStatus: 'VALIDEE' | 'REFUSEE') => {
    setRequests(
      requests.map((req) =>
        req.id_demande === id ? { ...req, statut: newStatus } : req
      )
    );
  };

  const exportToCSV = () => {
    const headers = ['ID Demande', 'Collaborateur', 'Service', 'Type', 'Date Début', 'Date Fin', 'Durée (j)', 'Statut', 'Motif'];
    const rows = requests.map((r) => [
      r.id_demande,
      r.collaborateur_nom,
      r.service,
      r.type_absence,
      r.date_debut,
      r.date_fin,
      r.nb_jours_ouvres,
      r.statut,
      `"${r.motif || ''}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `export_absences_gta_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filteredRequests = selectedService === 'TOUS'
    ? requests
    : requests.filter((r) => r.service === selectedService);

  const pendingRhValidation = requests.filter((r) => r.statut === 'EN_ATTENTE_RH');

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 bg-slate-50 min-h-screen">
      {/* En-tête Espace RH */}
      <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Espace RH Admin — Supervision Globale & KPI (GTA)</h1>
          <p className="text-sm text-gray-500">Vue d'ensemble de l'entreprise (100 collaborateurs), validation des congés exceptionnels et exports</p>
        </div>
        <div className="flex items-center space-x-3">
          <button
            onClick={exportToCSV}
            className="bg-emerald-700 text-white px-4 py-2 rounded-lg font-semibold text-sm hover:bg-emerald-800 transition flex items-center space-x-2 shadow-sm"
          >
            <span>📥 Export CSV GTA</span>
          </button>
          <span className="px-3 py-1 bg-red-50 text-red-700 font-bold text-sm rounded-full border border-red-200">
            Rôle : RH_ADMIN
          </span>
        </div>
      </div>

      {/* Cartes KPI Globaux Entreprise */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
          <span className="text-xs font-semibold text-gray-400 uppercase">Validations RH requises</span>
          <div className="text-3xl font-extrabold text-red-600 mt-1">{pendingRhValidation.length}</div>
          <p className="text-xs text-gray-500 mt-2">Congés exceptionnels / niveau 2</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
          <span className="text-xs font-semibold text-gray-400 uppercase">Taux d'absentéisme (Mois)</span>
          <div className="text-3xl font-extrabold text-blue-600 mt-1">2.4 %</div>
          <p className="text-xs text-gray-500 mt-2">Conforme aux objectifs SIRH</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
          <span className="text-xs font-semibold text-gray-400 uppercase">Total Jours CP Consommés</span>
          <div className="text-3xl font-extrabold text-purple-600 mt-1">485 j</div>
          <p className="text-xs text-gray-500 mt-2">Sur l'ensemble des salariés</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
          <span className="text-xs font-semibold text-gray-400 uppercase">Télétravail Moyen / Salarié</span>
          <div className="text-3xl font-extrabold text-emerald-600 mt-1">1.6 j / sem</div>
          <p className="text-xs text-gray-500 mt-2">Limite autorisée : 2j / sem</p>
        </div>
      </div>

      {/* Validation spécifique RH (Congés exceptionnels) */}
      {pendingRhValidation.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-6 shadow-sm">
          <h2 className="text-lg font-bold text-amber-900 mb-3 flex items-center space-x-2">
            <span>⚠️ Validation RH de 2nd niveau (Congés Exceptionnels)</span>
          </h2>
          <div className="overflow-x-auto bg-white rounded-lg border border-amber-200">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-amber-200 text-xs font-semibold text-amber-900 uppercase bg-amber-100/50">
                  <th className="py-3 px-4">Collaborateur</th>
                  <th className="py-3 px-4">Service</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Période</th>
                  <th className="py-3 px-4">Justificatif / Motif</th>
                  <th className="py-3 px-4 text-center">Action RH</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-amber-100 text-sm">
                {pendingRhValidation.map((req) => (
                  <tr key={req.id_demande}>
                    <td className="py-3 px-4 font-bold text-gray-900">{req.collaborateur_nom}</td>
                    <td className="py-3 px-4 text-gray-700">{req.service}</td>
                    <td className="py-3 px-4 font-semibold text-purple-700">{req.type_absence}</td>
                    <td className="py-3 px-4 text-gray-600">{req.date_debut} au {req.date_fin}</td>
                    <td className="py-3 px-4 text-gray-600 italic">{req.motif}</td>
                    <td className="py-3 px-4 text-center space-x-2">
                      <button
                        onClick={() => handleRhValidation(req.id_demande, 'VALIDEE')}
                        className="bg-emerald-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-emerald-700 transition"
                      >
                        Valider RH
                      </button>
                      <button
                        onClick={() => handleRhValidation(req.id_demande, 'REFUSEE')}
                        className="bg-red-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-red-700 transition"
                      >
                        Refuser RH
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Registre global et Filtrage par service */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-3">
          <h2 className="text-lg font-bold text-gray-900">Registre général des absences de l'entreprise</h2>
          <div className="flex items-center space-x-2">
            <span className="text-xs font-semibold text-gray-500">Filtrer par service :</span>
            <select
              value={selectedService}
              onChange={(e) => setSelectedService(e.target.value)}
              className="p-2 border border-gray-300 rounded-lg text-sm font-medium focus:ring-2 focus:ring-blue-500"
            >
              <option value="TOUS">Tous les services</option>
              <option value="RH">RH</option>
              <option value="IT">IT</option>
              <option value="COMPTA">COMPTA</option>
              <option value="VENTES">VENTES</option>
              <option value="LOG">LOG</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase tracking-wider bg-gray-50">
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-4">Collaborateur</th>
                <th className="py-3 px-4">Service</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Période</th>
                <th className="py-3 px-4">Durée</th>
                <th className="py-3 px-4">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {filteredRequests.map((req) => (
                <tr key={req.id_demande} className="hover:bg-gray-50">
                  <td className="py-3 px-4 font-mono text-gray-500">{req.id_demande}</td>
                  <td className="py-3 px-4 font-semibold text-gray-900">{req.collaborateur_nom}</td>
                  <td className="py-3 px-4 text-gray-600 font-medium">{req.service}</td>
                  <td className="py-3 px-4 text-gray-800">{req.type_absence}</td>
                  <td className="py-3 px-4 text-gray-600">{req.date_debut} au {req.date_fin}</td>
                  <td className="py-3 px-4 font-bold text-gray-900">{req.nb_jours_ouvres} j</td>
                  <td className="py-3 px-4">
                    <span className={`px-2.5 py-1 text-xs font-bold rounded-full ${
                      req.statut === 'VALIDEE'
                        ? 'bg-green-100 text-green-800'
                        : req.statut === 'EN_ATTENTE_RH'
                        ? 'bg-purple-100 text-purple-800'
                        : req.statut === 'REFUSEE'
                        ? 'bg-red-100 text-red-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}>
                      {req.statut}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
