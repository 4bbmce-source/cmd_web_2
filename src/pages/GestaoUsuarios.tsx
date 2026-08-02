import React, { useState, useEffect } from "react";
import {
  ArrowLeft,
  Users,
  Shield,
  Building2,
  Plus,
  Save,
  Edit,
  Trash2,
  X,
  ShieldAlert,
  UserPlus,
  CheckCircle2,
  AlertTriangle,
  Key,
  LogOut,
  Clock,
  ClipboardList,
  RefreshCw,
  Calendar,
  Mail,
  Copy,
  Check
} from "lucide-react";
import { Link } from "wouter";
import { useAuth, UserProfile } from "../context/AuthContext";
import { formatMatricula, isValidMatricula, validatePassword, checkDuplicateUser } from "../lib/utils";
import { getCurrentCycleDate, getOnDutyPersonnel } from "../lib/api";
import { ORGANIZATIONS } from "../lib/constants";

export default function GestaoUsuarios() {
  const {
    currentUser,
    personnelList,
    addPersonnel,
    updatePersonnel,
    removePersonnel,
    orgList,
    setOrgList,
    logout
  } = useAuth();

  const [activeTab, setActiveTab] = useState("comandantes");

  // Comandantes de Serviço State
  const [selectedDate, setSelectedDate] = useState(getCurrentCycleDate());
  const [onDutyPersonnel, setOnDutyPersonnel] = useState<any[]>([]);
  const [loadingOnDuty, setLoadingOnDuty] = useState(false);

  useEffect(() => {
    async function loadOnDuty() {
      setLoadingOnDuty(true);
      const data = await getOnDutyPersonnel(selectedDate);
      setOnDutyPersonnel(data);
      setLoadingOnDuty(false);
    }
    if (activeTab === "comandantes") {
      loadOnDuty();
    }
  }, [selectedDate, activeTab]);

  const onDutySupervisors = onDutyPersonnel.filter(p => p.role === 'supervisor');
  const onDutyFiscals = onDutyPersonnel.filter(p => p.role === 'fiscal');

  const getOrgName = (orgId: string) => {
    if (!orgId) return "Geral";
    const org = ORGANIZATIONS.find(o => o.id === orgId);
    return org ? org.name : orgId;
  };

  // Org Modal State
  const [showOrgModal, setShowOrgModal] = useState(false);
  const [editingOrg, setEditingOrg] = useState<any>(null);
  const [orgForm, setOrgForm] = useState({ name: "", city: "", battalion: "" });
  
  // Org Delete Modal State
  const [orgToDelete, setOrgToDelete] = useState<any>(null);

  // Efetivo Modal & Form State
  const [showPersonnelModal, setShowPersonnelModal] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [nomeGuerra, setNomeGuerra] = useState("");
  const [matricula, setMatricula] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [unidade, setUnidade] = useState("");
  const [role, setRole] = useState<"fiscal" | "supervisor">("fiscal");
  const [isAdmin, setIsAdmin] = useState(false);
  const [formError, setFormError] = useState("");
  const [copiedEmail, setCopiedEmail] = useState(false);

  // Delete Confirmation Modal State
  const [userToDelete, setUserToDelete] = useState<UserProfile | null>(null);
  const [notification, setNotification] = useState<string | null>(null);

  // Access check: Only Admins can access Gestao de Usuarios
  if (!currentUser.isAdmin) {
    return (
      <div className="max-w-md mx-auto p-6 my-12 bg-white rounded-2xl border border-red-100 shadow-sm text-center">
        <ShieldAlert className="w-12 h-12 text-red-500 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-gray-800">Acesso Restrito ao Painel Administrativo</h2>
        <p className="text-sm text-gray-600 mt-2 mb-6">
          Apenas usuários com a opção <strong>Administrador</strong> ativada possuem permissão para acessar a Gestão de Usuários.
        </p>
        <Link href="/" className="inline-flex items-center justify-center px-5 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-medium hover:bg-blue-700 transition-colors">
          Voltar ao Início
        </Link>
      </div>
    );
  }

  const showToast = (msg: string) => {
    setNotification(msg);
    setTimeout(() => {
      setNotification(null);
    }, 4000);
  };

  const resetPersonnelForm = () => {
    setEditingUserId(null);
    setNomeGuerra("");
    setMatricula("");
    setEmail("");
    setWhatsapp("");
    setUnidade("");
    setRole("fiscal");
    setIsAdmin(false);
    setFormError("");
    setCopiedEmail(false);
  };

  const handleOpenAddModal = () => {
    resetPersonnelForm();
    setShowPersonnelModal(true);
  };

  const handleOpenEditModal = (p: UserProfile) => {
    setEditingUserId(p.id);
    setNomeGuerra(p.nomeGuerra);
    setMatricula(p.matricula);
    setEmail(p.email || "");
    setWhatsapp(p.whatsapp || "");
    setUnidade(p.unidadeId || "");
    setRole(p.role || "fiscal");
    setIsAdmin(p.isAdmin || false);
    setFormError("");
    setCopiedEmail(false);
    setShowPersonnelModal(true);
  };

  const handleSaveEfetivo = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    if (!nomeGuerra || !matricula || !unidade || !whatsapp) {
      setFormError("Preencha todos os campos obrigatórios (*).");
      return;
    }

    if (!isValidMatricula(matricula)) {
      setFormError("Matrícula em formato inválido. Utilize o formato 000000-0-X (ex: 123456-1-A).");
      return;
    }

    // Check for duplicates (Matrícula, Email, Contato/WhatsApp)
    const candidateData = {
      id: editingUserId || undefined,
      matricula,
      email,
      whatsapp,
      nomeGuerra
    };

    const duplicateCheck = checkDuplicateUser(personnelList, candidateData);
    if (duplicateCheck.isDuplicate) {
      setFormError(duplicateCheck.message || "Dados duplicados identificados no sistema.");
      return;
    }

    const selectedOrg = orgList.find(o => o.id === unidade);
    
    if (editingUserId) {
      const updatedFields: Partial<UserProfile> = {
        nomeGuerra,
        matricula,
        whatsapp,
        unidadeId: unidade,
        unidadeNome: selectedOrg?.name || "",
        role,
        isAdmin
      };
      updatePersonnel(editingUserId, updatedFields);
      showToast(`Cadastro de ${nomeGuerra} atualizado com sucesso!`);
    } else {
      const newPerson: UserProfile = {
        id: Date.now().toString(),
        nomeGuerra,
        matricula,
        email: "",
        password: "",
        whatsapp,
        unidadeId: unidade,
        unidadeNome: selectedOrg?.name || "",
        role,
        isAdmin,
        status: "pending"
      };
      addPersonnel(newPerson);
      showToast(`Militar ${nomeGuerra} cadastrado no efetivo com sucesso!`);
    }
    
    setShowPersonnelModal(false);
    resetPersonnelForm();
  };

  const handleConfirmDeleteUser = () => {
    if (!userToDelete) return;
    removePersonnel(userToDelete.id);
    showToast(`Militar ${userToDelete.nomeGuerra} removido com sucesso.`);
    setUserToDelete(null);
    if (editingUserId === userToDelete.id) {
      setShowPersonnelModal(false);
      resetPersonnelForm();
    }
  };

  const handleConfirmDeleteOrg = () => {
    if (!orgToDelete) return;
    setOrgList(orgList.filter(o => o.id !== orgToDelete.id));
    showToast(`Unidade ${orgToDelete.name} excluída com sucesso.`);
    setOrgToDelete(null);
  };

  return (
    <div className="max-w-5xl mx-auto p-4 pb-24 relative">
      {/* Toast Notification */}
      {notification && (
        <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 border border-slate-700 animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="text-xs font-medium">{notification}</span>
        </div>
      )}

      {/* Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <nav className="flex items-center gap-4">
          <Link href="/" className="p-2 bg-white rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h2 className="text-xl font-bold text-gray-800">Gestão de Usuários e Efetivo</h2>
            <p className="text-xs text-gray-500">Controle de efetivo, níveis de acesso e unidades operacionais</p>
          </div>
        </nav>
      </div>

      {/* Tabs */}
      <div className="flex overflow-x-auto mb-6 bg-white rounded-xl border border-gray-100 p-1.5 hide-scrollbar shadow-sm">
        {[
          { id: 'comandantes', label: 'Comandantes de Serviço', icon: Clock },
          { id: 'efetivo', label: `Efetivo (${personnelList.length})`, icon: Users },
          { id: 'unidades', label: `Unidades (${orgList.length})`, icon: Building2 }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center justify-center gap-2 flex-1 min-w-[140px] px-4 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
              activeTab === tab.id ? 'bg-blue-50 text-blue-600 font-semibold' : 'text-gray-500 hover:bg-gray-50'
            }`}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4 md:p-8 shadow-sm">
        
        {/* TAB: COMANDANTES DE SERVICO */}
        {activeTab === 'comandantes' && (
          <div>
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 mb-6 pb-4 border-b border-gray-100">
              <div>
                <h3 className="text-lg font-semibold text-gray-800 flex items-center gap-2">
                  <Clock className="w-5 h-5 text-blue-600" /> 
                  Comandantes de Serviço
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Visualização de Supervisores e Fiscais de Dia cadastrados no serviço atual.
                </p>
              </div>

              <div className="flex items-center gap-2 px-3 py-1.5 bg-blue-50 border border-blue-100 text-blue-800 rounded-xl text-xs font-semibold shrink-0">
                <Calendar className="w-4 h-4 text-blue-600" />
                <span>Serviço Atual: <strong>{selectedDate.split('-').reverse().join('/')}</strong></span>
              </div>
            </div>

            {loadingOnDuty ? (
              <div className="flex flex-col items-center justify-center p-12 bg-gray-50 rounded-2xl border border-gray-100">
                <RefreshCw className="w-8 h-8 text-blue-500 animate-spin mb-4" />
                <p className="text-gray-500 font-medium">Buscando comandantes do dia...</p>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Supervisores */}
                <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
                  <div className="p-4 border-b border-gray-100 bg-purple-50 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-purple-100 flex items-center justify-center text-purple-600">
                        <ShieldAlert className="w-5 h-5" />
                      </div>
                      <h2 className="font-bold text-gray-800">Supervisores de Operações</h2>
                    </div>
                    <span className="bg-purple-100 text-purple-700 text-xs font-bold px-2 py-1 rounded-lg">
                      {onDutySupervisors.length}
                    </span>
                  </div>
                  <div className="p-4">
                    {onDutySupervisors.length === 0 ? (
                      <p className="text-sm text-gray-500 italic text-center py-4">Nenhum supervisor registrado para esta data.</p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {onDutySupervisors.map(sup => (
                          <div key={sup.userId} className="flex items-center justify-between p-3 border border-gray-100 rounded-xl hover:bg-gray-50 transition-colors">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-full bg-purple-50 flex items-center justify-center text-purple-600 font-bold">
                                {sup.userName.charAt(0)}
                              </div>
                              <div>
                                <div className="font-bold text-gray-800 text-sm">{sup.userName}</div>
                                <div className="text-[10px] font-semibold uppercase text-gray-400">Geral</div>
                              </div>
                            </div>
                            <div className="text-xs text-gray-400">
                              {new Date(sup.updatedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Fiscais */}
                <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
                  <div className="p-4 border-b border-gray-100 bg-blue-50 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center text-blue-600">
                        <ClipboardList className="w-5 h-5" />
                      </div>
                      <h2 className="font-bold text-gray-800">Fiscais de Dia</h2>
                    </div>
                    <span className="bg-blue-100 text-blue-700 text-xs font-bold px-2 py-1 rounded-lg">
                      {onDutyFiscals.length}
                    </span>
                  </div>
                  <div className="p-4">
                    {onDutyFiscals.length === 0 ? (
                      <p className="text-sm text-gray-500 italic text-center py-4">Nenhum fiscal registrado para esta data.</p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {onDutyFiscals.map(fiscal => (
                          <div key={fiscal.userId} className="flex items-center justify-between p-3 border border-gray-100 rounded-xl hover:bg-gray-50 transition-colors">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center text-blue-600 font-bold">
                                {fiscal.userName.charAt(0)}
                              </div>
                              <div>
                                <div className="font-bold text-gray-800 text-sm">{fiscal.userName}</div>
                                <div className="text-[10px] font-semibold uppercase text-gray-400">{getOrgName(fiscal.orgId)}</div>
                              </div>
                            </div>
                            <div className="text-xs text-gray-400">
                              {new Date(fiscal.updatedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB: EFETIVO */}
        {activeTab === 'efetivo' && (
          <div>
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 mb-6 pb-4 border-b border-gray-100">
              <div>
                <h3 className="text-lg font-semibold text-gray-800 flex items-center gap-2">
                  <Users className="w-5 h-5 text-blue-600" /> 
                  Efetivo Cadastrado
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Gerencie os militares, vincule unidades e defina as permissões no ComandoWeb.
                </p>
              </div>

              <button
                onClick={handleOpenAddModal}
                className="px-4 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-medium hover:bg-blue-700 transition-all flex items-center justify-center gap-2 shadow-sm hover:shadow cursor-pointer shrink-0"
              >
                <UserPlus className="w-4 h-4" /> Novo Militar
              </button>
            </div>

            {personnelList.length === 0 ? (
              <div className="text-center py-12 bg-gray-50 rounded-2xl border border-dashed border-gray-200 text-gray-500">
                <Users className="w-10 h-10 text-gray-300 mx-auto mb-3" />
                <p className="text-sm font-medium text-gray-700 mb-1">Nenhum militar cadastrado</p>
                <p className="text-xs text-gray-500 mb-4">Clique no botão abaixo para adicionar o primeiro militar ao sistema.</p>
                <button
                  onClick={handleOpenAddModal}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 inline-flex items-center gap-2"
                >
                  <Plus className="w-4 h-4" /> Cadastrar Militar
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-gray-50 border-y border-gray-100">
                      <th className="p-3 text-xs font-bold text-gray-500 uppercase">Militar / Matrícula</th>
                      <th className="p-3 text-xs font-bold text-gray-500 uppercase">Contato</th>
                      <th className="p-3 text-xs font-bold text-gray-500 uppercase">Unidade / OBM</th>
                      <th className="p-3 text-xs font-bold text-gray-500 uppercase">Perfil / Status</th>
                      <th className="p-3 text-xs font-bold text-gray-500 uppercase text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {personnelList.map((p) => {
                      const isPendingPassword = !p.password || p.status === "pending";
                      return (
                        <tr key={p.id} className="hover:bg-blue-50/30 transition-colors group">
                          <td className="p-3 text-sm">
                            <div className="font-semibold text-gray-800">{p.nomeGuerra}</div>
                            <div className="text-xs text-gray-400 font-mono">Matrícula: {p.matricula}</div>
                          </td>
                          <td className="p-3 text-xs text-gray-600">
                            <div>{p.email || <span className="text-amber-600 italic font-normal">Informar no 1º Acesso</span>}</div>
                            {p.whatsapp && <div className="text-gray-400 mt-0.5">{p.whatsapp}</div>}
                          </td>
                          <td className="p-3 text-xs text-gray-700 font-medium">
                            {p.unidadeNome || 'Não informada'}
                          </td>
                          <td className="p-3 text-sm">
                            <div className="flex flex-col gap-1 items-start">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${p.role === 'supervisor' ? 'bg-purple-100 text-purple-700 border border-purple-200' : 'bg-blue-100 text-blue-700 border border-blue-200'}`}>
                                  {p.role === 'supervisor' ? 'Supervisor' : 'Fiscal'}
                                </span>
                                {p.isAdmin && (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-red-100 text-red-700 border border-red-200 flex items-center gap-1">
                                    <Shield className="w-2.5 h-2.5 text-red-600" /> Admin
                                  </span>
                                )}
                              </div>
                              {/* Status Badge */}
                              {isPendingPassword ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                  <Clock className="w-3 h-3 text-amber-600" /> Aguardando Senha
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Ativo
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button 
                                onClick={() => handleOpenEditModal(p)}
                                className="px-2.5 py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50 rounded-lg transition-colors flex items-center gap-1 border border-blue-200 cursor-pointer"
                                title="Editar dados do militar"
                              >
                                <Edit className="w-3.5 h-3.5" /> Editar
                              </button>
                              <button 
                                onClick={() => setUserToDelete(p)}
                                className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                title="Excluir militar do efetivo"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB: UNIDADES */}
        {activeTab === 'unidades' && (
          <div>
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 mb-6">
              <div>
                <h3 className="text-lg font-semibold text-gray-800 flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-blue-500" /> 
                  Relação de Unidades (OBM)
                </h3>
                <p className="text-sm text-gray-500 mt-1">Unidades disponíveis para seleção no preenchimento de formulários e cadastro de efetivo.</p>
              </div>
              <button
                onClick={() => {
                  setEditingOrg(null);
                  setOrgForm({ name: "", city: "", battalion: "" });
                  setShowOrgModal(true);
                }}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors flex items-center gap-2"
              >
                <Plus className="w-4 h-4" /> Nova Unidade
              </button>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {orgList.map(org => (
                <div key={org.id} className="p-4 border border-gray-100 rounded-xl bg-gray-50 flex justify-between items-center group transition-all hover:border-blue-200">
                  <div>
                    <h4 className="font-semibold text-gray-700">{org.name}</h4>
                    <p className="text-xs text-gray-500 mt-0.5">{org.city} | {org.battalion}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button 
                      onClick={() => {
                        setEditingOrg(org);
                        setOrgForm({ name: org.name, city: org.city, battalion: org.battalion });
                        setShowOrgModal(true);
                      }}
                      className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                      title="Editar"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                    <button 
                      onClick={() => setOrgToDelete(org)}
                      className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                      title="Excluir"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
              {orgList.length === 0 && (
                <div className="col-span-full text-center py-8 bg-gray-50 rounded-xl border border-dashed border-gray-200 text-gray-500 text-sm">
                  Nenhuma unidade cadastrada.
                </div>
              )}
            </div>
          </div>
        )}

      </div>

      {/* MODAL EFETIVO (ADICIONAR / EDITAR MILITAR) */}
      {showPersonnelModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl flex flex-col my-8 animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="flex justify-between items-center p-5 border-b border-gray-100">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
                  {editingUserId ? <Edit className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="font-bold text-gray-800 text-base">
                    {editingUserId ? 'Editar Militar e Permissões' : 'Cadastrar Novo Militar'}
                  </h3>
                  <p className="text-xs text-gray-500">
                    {editingUserId ? 'Atualize os dados e o nível de acesso do militar.' : 'Preencha as informações para cadastrar no sistema.'}
                  </p>
                </div>
              </div>
              <button 
                onClick={() => {
                  setShowPersonnelModal(false);
                  resetPersonnelForm();
                }} 
                className="text-gray-400 hover:text-gray-600 p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            {/* Modal Body Form */}
            <form onSubmit={handleSaveEfetivo} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 bg-red-50 text-red-700 rounded-xl border border-red-200 flex items-start gap-2.5 text-xs">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <p>{formError}</p>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5">
                    Nome de Guerra *
                  </label>
                  <input
                    type="text"
                    required
                    value={nomeGuerra}
                    onChange={e => setNomeGuerra(e.target.value)}
                    placeholder="Ex: Sgt Silva"
                    className="w-full border border-gray-200 rounded-xl py-2.5 px-3.5 text-sm bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-100 focus:border-blue-400 transition-all outline-none"
                  />
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider">
                      Matrícula *
                    </label>
                    <span className="text-[10px] text-gray-400 font-mono">000000-0-X</span>
                  </div>
                  <input
                    type="text"
                    required
                    value={matricula}
                    onChange={e => setMatricula(formatMatricula(e.target.value))}
                    placeholder="Ex: 123456-1-A"
                    maxLength={10}
                    className="w-full border border-gray-200 rounded-xl py-2.5 px-3.5 text-sm bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-100 focus:border-blue-400 transition-all outline-none font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5">
                    E-mail
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type="email"
                      readOnly
                      value={email}
                      placeholder="Preenchido no 1º Acesso"
                      className="w-full border border-gray-200 rounded-xl py-2.5 pl-3.5 pr-10 text-sm bg-gray-100 text-gray-700 cursor-not-allowed outline-none select-all"
                    />
                    {email && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(email);
                          setCopiedEmail(true);
                          setTimeout(() => setCopiedEmail(false), 2000);
                        }}
                        title="Copiar e-mail"
                        className="absolute right-2.5 p-1 text-gray-500 hover:text-blue-600 rounded-lg hover:bg-gray-200 transition-colors"
                      >
                        {copiedEmail ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5">
                    WhatsApp para Contato *
                  </label>
                  <input
                    type="text"
                    required
                    value={whatsapp}
                    onChange={e => setWhatsapp(e.target.value)}
                    placeholder="(85) 99999-0000"
                    className="w-full border border-gray-200 rounded-xl py-2.5 px-3.5 text-sm bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-100 focus:border-blue-400 transition-all outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5">
                    Unidade / OBM *
                  </label>
                  <select
                    required
                    value={unidade}
                    onChange={e => setUnidade(e.target.value)}
                    className="w-full border border-gray-200 rounded-xl py-2.5 px-3.5 text-sm bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-100 focus:border-blue-400 transition-all outline-none"
                  >
                    <option value="">Selecione a Unidade</option>
                    {orgList.map(org => (
                      <option key={org.id} value={org.id}>
                        {org.name} - {org.city}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5">
                    Perfil de Acesso (Função) *
                  </label>
                  <select
                    value={role}
                    onChange={e => setRole(e.target.value as "fiscal" | "supervisor")}
                    className="w-full border border-gray-200 rounded-xl py-2.5 px-3.5 text-sm bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-100 focus:border-blue-400 transition-all outline-none"
                  >
                    <option value="fiscal">Fiscal de Dia (Acesso restrito ao Painel do Fiscal)</option>
                    <option value="supervisor">Supervisor Operacional (Acesso restrito ao Painel de Supervisor)</option>
                  </select>
                </div>
              </div>

              {/* Admin Checkbox */}
              <div className="pt-2">
                <label className="flex items-center gap-3 p-3 rounded-xl border border-gray-100 bg-gray-50/70 hover:bg-gray-50 cursor-pointer transition-colors">
                  <input 
                    type="checkbox"
                    checked={isAdmin}
                    onChange={e => setIsAdmin(e.target.checked)}
                    className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
                  />
                  <div>
                    <span className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 text-red-500" />
                      Privilégios de Administrador
                    </span>
                  </div>
                </label>
              </div>

              {/* Modal Footer Actions */}
              <div className="pt-4 border-t border-gray-100 flex flex-col sm:flex-row justify-between items-center gap-3">
                {editingUserId ? (
                  <button
                    type="button"
                    onClick={() => {
                      const user = personnelList.find(p => p.id === editingUserId);
                      if (user) setUserToDelete(user);
                    }}
                    className="w-full sm:w-auto px-4 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-xl transition-colors flex items-center justify-center gap-1.5 border border-red-200"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Excluir Militar
                  </button>
                ) : <div />}

                <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setShowPersonnelModal(false);
                      resetPersonnelForm();
                    }}
                    className="flex-1 sm:flex-none px-4 py-2.5 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors border border-gray-200"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="flex-1 sm:flex-none px-5 py-2.5 text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 rounded-xl transition-colors flex items-center justify-center gap-1.5 shadow-sm"
                  >
                    <Save className="w-4 h-4" /> {editingUserId ? 'Salvar Alterações' : 'Cadastrar Militar'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONFIRMAÇÃO DE EXCLUSÃO DE MILITAR */}
      {userToDelete && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl p-6 text-center animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-gray-800 mb-2">Excluir Militar do Efetivo?</h3>
            <p className="text-xs text-gray-600 mb-6">
              Tem certeza que deseja remover <strong>{userToDelete.nomeGuerra}</strong> (Matrícula: {userToDelete.matricula}) do cadastro? Esta ação é irreversível.
            </p>
            <div className="flex gap-3 justify-center">
              <button
                onClick={() => setUserToDelete(null)}
                className="flex-1 px-4 py-2.5 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl border border-gray-200 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmDeleteUser}
                className="flex-1 px-4 py-2.5 text-xs font-semibold bg-red-600 text-white hover:bg-red-700 rounded-xl transition-colors flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" /> Confirmar Exclusão
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMAÇÃO DE EXCLUSÃO DE UNIDADE */}
      {orgToDelete && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl p-6 text-center animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-gray-800 mb-2">Excluir Unidade (OBM)?</h3>
            <p className="text-xs text-gray-600 mb-6">
              Tem certeza que deseja excluir a unidade <strong>{orgToDelete.name}</strong>? Esta ação é irreversível e pode afetar relatórios vinculados a ela.
            </p>
            <div className="flex gap-3 justify-center">
              <button
                onClick={() => setOrgToDelete(null)}
                className="flex-1 px-4 py-2.5 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl border border-gray-200 transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmDeleteOrg}
                className="flex-1 px-4 py-2.5 text-xs font-semibold bg-red-600 text-white hover:bg-red-700 rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" /> Confirmar Exclusão
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL UNIDADES */}
      {showOrgModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl flex flex-col">
            <div className="flex justify-between items-center p-5 border-b border-gray-100">
              <h3 className="font-bold text-gray-800">{editingOrg ? 'Editar Unidade' : 'Nova Unidade'}</h3>
              <button onClick={() => setShowOrgModal(false)} className="text-gray-400 hover:text-gray-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <form 
              onSubmit={e => {
                e.preventDefault();
                if (editingOrg) {
                  setOrgList(orgList.map(o => o.id === editingOrg.id ? { ...o, ...orgForm } : o));
                  showToast("Unidade atualizada com sucesso!");
                } else {
                  setOrgList([...orgList, { id: `org_${Date.now()}`, ...orgForm }]);
                  showToast("Unidade cadastrada com sucesso!");
                }
                setShowOrgModal(false);
              }}
              className="p-5 space-y-4"
            >
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Nome da Unidade / OBM</label>
                <input
                  type="text"
                  required
                  value={orgForm.name}
                  onChange={e => setOrgForm({ ...orgForm, name: e.target.value })}
                  placeholder="Ex: 1ªCia/4ºBBM"
                  className="w-full border border-gray-200 rounded-lg py-2.5 px-4 text-sm bg-gray-50 focus:ring-2 focus:ring-blue-100 focus:border-blue-300 transition-all outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Cidade / Localização</label>
                <input
                  type="text"
                  required
                  value={orgForm.city}
                  onChange={e => setOrgForm({ ...orgForm, city: e.target.value })}
                  placeholder="Ex: Iguatu"
                  className="w-full border border-gray-200 rounded-lg py-2.5 px-4 text-sm bg-gray-50 focus:ring-2 focus:ring-blue-100 focus:border-blue-300 transition-all outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Batalhão</label>
                <input
                  type="text"
                  required
                  value={orgForm.battalion}
                  onChange={e => setOrgForm({ ...orgForm, battalion: e.target.value })}
                  placeholder="Ex: 4º BBM"
                  className="w-full border border-gray-200 rounded-lg py-2.5 px-4 text-sm bg-gray-50 focus:ring-2 focus:ring-blue-100 focus:border-blue-300 transition-all outline-none"
                />
              </div>
              <div className="pt-4 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowOrgModal(false)}
                  className="px-5 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 rounded-lg transition-colors flex items-center gap-2"
                >
                  <Save className="w-4 h-4" /> Salvar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

