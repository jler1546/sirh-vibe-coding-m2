import React, { useState } from 'react';
import { KpiCards } from '../components/KpiCards';
import { LeaveRequestForm } from '../components/LeaveRequestForm';
import { mockLeaveBalance, mockLeaveRequests } from '../mockData/timeOffData';
import { LeaveRequest } from '../types/timeOff';

export const TimeOffDashboard: React.FC = () => {
  const [showForm, setShowForm] = useState(false);
  const [requests, setRequests] = useState<LeaveRequest[]>(mockLeaveRequests);
  const [balance, setBalance] = useState(mockLeaveBalance);

  const handleCreateRequest = (formData: any) => {
    const newRequest: LeaveRequest = {
      id_demande: `REQ-2026-00${requests.length + 1}`,
      id_collaborateur: 1001,
      type_absence: formData.type_absence,
      date_debut: formData.date_debut,
      date_fin: formData.date_fin,
      demi_journee_debut: formData.demi_journee_debut,
      demi_journee_fin: formData.demi_journee_fin,
      nb_jours_ouvres: formData.nb_jours_ouvres,
      statut: 'EN_ATTENTE_MANAGER',
      motif: formData.motif,
      date_creation: new Date().toISOString().split('T')[0],
    };

    setRequests([newRequest, ...requests]);
    setShowForm(false);
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 bg-slate-50 min-h-screen">
      {/* En-tête */}
      <div className="flex justify-between items-center bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Temps, Absences & Télétravail (GTA)</h1>
          <p className="text-sm text-gray-500">Module ADP - Gestion des congés, soldes et télétravail</p>
        </div>
        {!showForm && (
          <button
            onClick={() => setShowForm(true)}
            className="bg-blue-600 text-white px-5 py-2.5 rounded-lg font-semibold hover:bg-blue-700 transition shadow-sm"
          >
            + Nouvelle demande
          </button>
        )}
      </div>

      {/* Formulaire de demande (si ouvert) */}
      {showForm && (
        <LeaveRequestForm
          balance={balance}
          onSubmit={handleCreateRequest}
          onCancel={() => setShowForm(false)}
        />
      )}

      {/* Cartes KPI (Soldes) */}
      <KpiCards balance={balance} />

      {/* Tableau des demandes récentes */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
        <h2 className="text-lg font-bold text-gray-900 mb-4">Mes demandes d'absences</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase tracking-wider bg-gray-50">
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Période</th>
                <th className="py-3 px-4">Durée</th>
                <th className="py-3 px-4">Motif / Commentaire</th>
                <th className="py-3 px-4">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {requests.map((req) => (
                <tr key={req.id_demande} className="hover:bg-gray-50 transition">
                  <td className="py-3 px-4 font-semibold text-gray-700">{req.id_demande}</td>
                  <td className="py-3 px-4 font-medium text-gray-900">{req.type_absence}</td>
                  <td className="py-3 px-4 text-gray-600">{req.date_debut} au {req.date_fin}</td>
                  <td className="py-3 px-4 font-semibold text-blue-700">{req.nb_jours_ouvres} j</td>
                  <td className="py-3 px-4 text-gray-500 italic">{req.motif || '-'}</td>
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
