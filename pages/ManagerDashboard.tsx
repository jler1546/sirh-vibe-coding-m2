import React, { useState } from 'react';
import { LeaveRequest } from '../types/timeOff';

// Données de démonstration avec nom des collaborateurs de l'équipe (id_manager)
const initialTeamRequests: (LeaveRequest & { collaborateur_nom: string })[] = [
  {
    id_demande: 'REQ-2026-002',
    id_collaborateur: 1042,
    collaborateur_nom: 'DUBOIS Sophie',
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
    id_demande: 'REQ-2026-003',
    id_collaborateur: 1055,
    collaborateur_nom: 'MARTIN Marc',
    type_absence: 'RTT',
    date_debut: '2026-11-20',
    date_fin: '2026-11-20',
    demi_journee_debut: false,
    demi_journee_fin: false,
    nb_jours_ouvres: 1,
    statut: 'EN_ATTENTE_MANAGER',
    motif: 'Rendez-vous personnel',
    date_creation: '2026-11-06',
  },
  {
    id_demande: 'REQ-2026-001',
    id_collaborateur: 1012,
    collaborateur_nom: 'BERNARD Claire',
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

export const ManagerDashboard: React.FC = () => {
  const [requests, setRequests] = useState(initialTeamRequests);

  const handleAction = (id: string, newStatus: 'VALIDEE' | 'REFUSEE') => {
    setRequests(
      requests.map((req) =>
        req.id_demande === id ? { ...req, statut: newStatus } : req
      )
    );
  };

  const pendingRequests = requests.filter((r) => r.statut === 'EN_ATTENTE_MANAGER');

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 bg-slate-50 min-h-screen">
      {/* En-tête Espace Manager */}
      <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Espace Manager — Validation & Équipe</h1>
          <p className="text-sm text-gray-500">Périmètre restreint : Visualisation et gestion de votre équipe (id_manager)</p>
        </div>
        <span className="px-3 py-1 bg-purple-50 text-purple-700 font-bold text-sm rounded-full border border-purple-200">
          Rôle : MANAGER
        </span>
      </div>

      {/* Cartes KPI Équipe */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
          <span className="text-xs font-semibold text-gray-400 uppercase">Demandes à valider</span>
          <div className="text-3xl font-extrabold text-amber-600 mt-1">{pendingRequests.length}</div>
          <p className="text-xs text-gray-500 mt-2">Action requise de votre part</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
          <span className="text-xs font-semibold text-gray-400 uppercase">Absents aujourd'hui</span>
          <div className="text-3xl font-extrabold text-blue-600 mt-1">1</div>
          <p className="text-xs text-gray-500 mt-2">1 collaborateur en CP</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
          <span className="text-xs font-semibold text-gray-400 uppercase">En Télétravail aujourd'hui</span>
          <div className="text-3xl font-extrabold text-emerald-600 mt-1">2</div>
          <p className="text-xs text-gray-500 mt-2">Respect des quotas d'équipe ok</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
          <span className="text-xs font-semibold text-gray-400 uppercase">Solde Moyen Équipe</span>
          <div className="text-3xl font-extrabold text-slate-800 mt-1">16.4 j</div>
          <p className="text-xs text-gray-500 mt-2">Moyenne CP + RTT restants</p>
        </div>
      </div>

      {/* Section 1 : Demandes en attente de validation */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
        <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center justify-between">
          <span>Demandes en attente de validation</span>
          <span className="text-xs bg-amber-100 text-amber-800 px-2.5 py-1 rounded-full font-bold">
            {pendingRequests.length} en attente
          </span>
        </h2>

        {pendingRequests.length === 0 ? (
          <p className="text-gray-500 text-sm italic py-4">Aucune demande en attente de validation pour le moment.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase tracking-wider bg-gray-50">
                  <th className="py-3 px-4">Collaborateur</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Période</th>
                  <th className="py-3 px-4">Durée</th>
                  <th className="py-3 px-4">Motif</th>
                  <th className="py-3 px-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-sm">
                {pendingRequests.map((req) => (
                  <tr key={req.id_demande} className="hover:bg-gray-50 transition">
                    <td className="py-3 px-4 font-bold text-gray-900">{req.collaborateur_nom}</td>
                    <td className="py-3 px-4 font-medium text-gray-800">{req.type_absence}</td>
                    <td className="py-3 px-4 text-gray-600">{req.date_debut} au {req.date_fin}</td>
                    <td className="py-3 px-4 font-bold text-blue-700">{req.nb_jours_ouvres} j</td>
                    <td className="py-3 px-4 text-gray-500 italic">{req.motif || '-'}</td>
                    <td className="py-3 px-4 text-center space-x-2">
                      <button
                        onClick={() => handleAction(req.id_demande, 'VALIDEE')}
                        className="bg-emerald-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-emerald-700 transition"
                      >
                        Valider
                      </button>
                      <button
                        onClick={() => handleAction(req.id_demande, 'REFUSEE')}
                        className="bg-red-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-red-700 transition"
                      >
                        Refuser
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Section 2 : Historique et planning de l'équipe */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
        <h2 className="text-lg font-bold text-gray-900 mb-4">Planning & Historique de l'équipe</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase tracking-wider bg-gray-50">
                <th className="py-3 px-4">Collaborateur</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Période</th>
                <th className="py-3 px-4">Durée</th>
                <th className="py-3 px-4">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {requests.map((req) => (
                <tr key={req.id_demande} className="hover:bg-gray-50">
                  <td className="py-3 px-4 font-semibold text-gray-900">{req.collaborateur_nom}</td>
                  <td className="py-3 px-4 text-gray-700">{req.type_absence}</td>
                  <td className="py-3 px-4 text-gray-600">{req.date_debut} au {req.date_fin}</td>
                  <td className="py-3 px-4 text-gray-800">{req.nb_jours_ouvres} j</td>
                  <td className="py-3 px-4">
                    <span className={`px-2.5 py-1 text-xs font-bold rounded-full ${
                      req.statut === 'VALIDEE'
                        ? 'bg-green-100 text-green-800'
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
