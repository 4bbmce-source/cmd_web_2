import { useLocation } from "wouter";
import { ClipboardList, ShieldAlert, Users, Lock, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function EscolhaPainel() {
  const { currentUser } = useAuth();
  const [, setLocation] = useLocation();

  const canAccessFiscal = currentUser?.role === 'fiscal';
  const canAccessSupervisor = currentUser?.role === 'supervisor';
  const canAccessGestao = !!currentUser?.isAdmin;

  const handleNavigate = (path: string, allowed: boolean, reason: string) => {
    if (allowed) {
      setLocation(path);
    } else {
      alert(reason);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-[calc(100vh-45px)] bg-[#f8f9fa] p-4">
      <div className="max-w-md w-full bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm">
        <div className="p-8 border-b border-gray-100 text-center bg-gradient-to-b from-blue-50/50 to-transparent">
          <h1 className="text-2xl font-bold tracking-tight text-gray-800">ComandoWeb</h1>
          <p className="text-sm text-gray-500 mt-1">Gestão Integrada de Prontidão e Emergências Operacionais</p>
          
          <div className="mt-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gray-100 text-xs text-gray-600 font-medium">
            <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
            Perfil: <strong className="text-gray-800">{currentUser.nomeGuerra}</strong> ({currentUser.isAdmin ? 'Admin' : currentUser.role === 'supervisor' ? 'Supervisor' : 'Fiscal'})
          </div>
        </div>
        
        <div className="p-8">
          <h2 className="text-xs font-bold text-gray-400 uppercase tracking-widest text-center mb-6">Painéis Operacionais</h2>
          
          <div className="space-y-4">
            {/* Fiscal Panel Card */}
            <div
              onClick={() =>
                handleNavigate(
                  "/relatorio-operacional",
                  canAccessFiscal,
                  "Acesso Restrito: O Painel do Fiscal é exclusivo para militares com a função de Fiscal de Dia."
                )
              }
              className={`flex items-center p-4 border rounded-xl transition-all group cursor-pointer ${
                canAccessFiscal
                  ? "border-gray-100 hover:bg-blue-50/50 hover:border-blue-200"
                  : "border-gray-100 bg-gray-50/60 opacity-60 hover:border-gray-200"
              }`}
            >
              <div
                className={`p-3 rounded-lg transition-colors ${
                  canAccessFiscal
                    ? "bg-blue-50 text-blue-600 group-hover:bg-blue-100 group-hover:text-blue-700"
                    : "bg-gray-100 text-gray-400"
                }`}
              >
                <ClipboardList className="w-6 h-6" />
              </div>
              <div className="ml-4 flex-1">
                <div className="flex items-center justify-between">
                  <h3
                    className={`font-semibold ${
                      canAccessFiscal ? "text-gray-700 group-hover:text-blue-600" : "text-gray-500"
                    }`}
                  >
                    Fiscal de Dia
                  </h3>
                  {!canAccessFiscal && (
                    <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                      <Lock className="w-3 h-3" /> Restrito
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  {canAccessFiscal
                    ? currentUser?.isAdmin
                      ? "Preencher Relatório Operacional (Acesso livre a todas as OBMs)"
                      : `Preencher Relatório Operacional (${currentUser?.unidadeNome})`
                    : "Exclusivo para Fiscal de Dia"}
                </p>
              </div>
            </div>

            {/* Supervisor Panel Card */}
            <div
              onClick={() =>
                handleNavigate(
                  "/supervisor",
                  canAccessSupervisor,
                  "Acesso Restrito: O Painel de Supervisor Operacional é exclusivo para militares com a função de Supervisor Operacional."
                )
              }
              className={`flex items-center p-4 border rounded-xl transition-all group cursor-pointer ${
                canAccessSupervisor
                  ? "border-gray-100 hover:bg-purple-50/50 hover:border-purple-200"
                  : "border-gray-100 bg-gray-50/60 opacity-60 hover:border-gray-200"
              }`}
            >
              <div
                className={`p-3 rounded-lg transition-colors ${
                  canAccessSupervisor
                    ? "bg-purple-50 text-purple-600 group-hover:bg-purple-100 group-hover:text-purple-700"
                    : "bg-gray-100 text-gray-400"
                }`}
              >
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div className="ml-4 flex-1">
                <div className="flex items-center justify-between">
                  <h3
                    className={`font-semibold ${
                      canAccessSupervisor ? "text-gray-700 group-hover:text-purple-600" : "text-gray-500"
                    }`}
                  >
                    Supervisor Operacional
                  </h3>
                  {!canAccessSupervisor && (
                    <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                      <Lock className="w-3 h-3" /> Restrito
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  {canAccessSupervisor
                    ? "Visão consolidada e semáforos operacionais"
                    : "Exclusivo para Supervisor Operacional"}
                </p>
              </div>
            </div>

            {/* User Management Card */}
            <div
              onClick={() =>
                handleNavigate(
                  "/gestao-usuarios",
                  canAccessGestao,
                  "Acesso Restrito: Apenas usuários com permissão de Administrador (botão Administrador marcado) podem acessar a Gestão de Usuários."
                )
              }
              className={`flex items-center p-4 border rounded-xl transition-all group cursor-pointer ${
                canAccessGestao
                  ? "border-gray-100 hover:bg-red-50/50 hover:border-red-200"
                  : "border-gray-100 bg-gray-50/60 opacity-60 hover:border-gray-200"
              }`}
            >
              <div
                className={`p-3 rounded-lg transition-colors ${
                  canAccessGestao
                    ? "bg-red-50 text-red-600 group-hover:bg-red-100 group-hover:text-red-700"
                    : "bg-gray-100 text-gray-400"
                }`}
              >
                <Users className="w-6 h-6" />
              </div>
              <div className="ml-4 flex-1">
                <div className="flex items-center justify-between">
                  <h3
                    className={`font-semibold ${
                      canAccessGestao ? "text-gray-700 group-hover:text-red-600" : "text-gray-500"
                    }`}
                  >
                    Gestão de Usuários
                  </h3>
                  {!canAccessGestao && (
                    <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                      <Lock className="w-3 h-3" /> Apenas Admin
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-gray-400 mt-0.5">Controle de efetivo, níveis de acesso e OBMs</p>
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}

