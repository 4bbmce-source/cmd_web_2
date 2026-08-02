import { useState, useEffect } from "react";
import { getCurrentCycleDate, getAllDailyReports, getTrafficLightStatus, registerOnDuty, unregisterOnDuty, getOnDutyPersonnel } from "../lib/api";
import { VEHICLES } from "../lib/constants";
import { 
  Phone, Search, Users, CarFront, Activity, ShieldAlert, FileText, ArrowLeft, 
  Building2, CheckCircle2, Clock, Wrench, Flame, ShieldCheck, Layers, 
  Copy, AlertCircle, AlertTriangle, ChevronDown, ChevronUp, FileSpreadsheet, RefreshCw, LogOut, Shield
} from "lucide-react";
import { Link } from "wouter";
import { useAuth } from "../context/AuthContext";
import { jsPDF } from "jspdf";
import "jspdf-autotable";

export default function PainelSupervisor() {
  const { currentUser, orgList, personnelList, logout } = useAuth();
  const [selectedDate, setSelectedDate] = useState(() => getCurrentCycleDate());
  const date = selectedDate; // Alias for date calculations within component

  // Access is strictly restricted to military personnel with the 'supervisor' role
  const canAccess = currentUser.role === 'supervisor';

  const [reports, setReports] = useState<any[]>([]);
  const [prevReports, setPrevReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [onlineFiscals, setOnlineFiscals] = useState<string[]>([]);
  
  const [supervisorName, setSupervisorName] = useState(() => {
    return localStorage.getItem('comandoweb_supervisor_' + selectedDate) || currentUser.nomeGuerra || 'MAJ BM PRADO';
  });

  const [activeTab, setActiveTab] = useState<"geral" | "obm">("geral");
  const [filterBattalion, setFilterBattalion] = useState("Todos");
  const [search, setSearch] = useState("");
  
  // Controls expanded state in OBM tab (default all expanded for infinite scroll feel, or toggleable)
  const [expandedOrgs, setExpandedOrgs] = useState<Record<string, boolean>>({});

  // Custom Modals
  const [showReplaceModal, setShowReplaceModal] = useState(false);

  useEffect(() => {
    async function syncSupervisor() {
      const currentCycle = getCurrentCycleDate();
      const onDutyList = await getOnDutyPersonnel(selectedDate);
      const registeredSup = onDutyList.find(p => p.role === 'supervisor');

      if (registeredSup) {
        setSupervisorName(registeredSup.userName);
        localStorage.setItem('comandoweb_supervisor_' + selectedDate, registeredSup.userName);
      } else {
        localStorage.removeItem('comandoweb_supervisor_' + selectedDate);
        if (canAccess && selectedDate === currentCycle && currentUser?.role === 'supervisor') {
          const newSupName = currentUser.nomeGuerra || currentUser.name || 'Supervisor';
          setSupervisorName(newSupName);
          localStorage.setItem('comandoweb_supervisor_' + selectedDate, newSupName);
          if (currentUser.id) {
            await registerOnDuty(
              currentUser.id,
              newSupName,
              'supervisor',
              selectedDate
            );
          }
        } else {
          setSupervisorName('Aguardando novo Supervisor');
        }
      }
    }

    syncSupervisor();
  }, [selectedDate, currentUser, canAccess]);

  useEffect(() => {
    const handleStorageChange = () => {
      const onlineFiscalsStr = localStorage.getItem("comandoweb_online_fiscals") || "[]";
      setOnlineFiscals(JSON.parse(onlineFiscalsStr));
    };
    
    // Initial load
    handleStorageChange();

    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, []);

  useEffect(() => {
    if (canAccess) {
      loadData(true);
      // Auto-poll every 10 seconds for real-time updates from Fiscais
      const interval = setInterval(() => {
        loadData(false);
      }, 10000);
      return () => clearInterval(interval);
    }
  }, [selectedDate, canAccess]);

  async function loadData(isInitial = false) {
    if (isInitial) setLoading(true);
    else setRefreshing(true);

    try {
      const data = await getAllDailyReports(selectedDate);
      
      const prevDateObj = new Date(selectedDate);
      prevDateObj.setDate(prevDateObj.getDate() - 1);
      const prevDateStr = prevDateObj.toISOString().split('T')[0];
      const prevData = await getAllDailyReports(prevDateStr);

      setReports(data);
      setPrevReports(prevData);
      setErrorMsg("");
    } catch (e: any) {
      console.error(e);
      if (isInitial) setErrorMsg(e.message || String(e));
    }

    if (isInitial) setLoading(false);
    else setRefreshing(false);
  }

  function handleOpenReplaceSupervisor() {
    setShowReplaceModal(true);
  }

  async function confirmReplaceSupervisor() {
    localStorage.removeItem('comandoweb_supervisor_' + selectedDate);
    await unregisterOnDuty('supervisor', selectedDate);
    setSupervisorName('Aguardando novo Supervisor');
    setShowReplaceModal(false);
    logout();
  }

  const getReportForOrg = (orgId: string) => {
    return reports.find(r => r.organization_id === orgId) || null;
  };

  const filteredOrgs = orgList.filter(org => {
    if (filterBattalion !== "Todos" && org.battalion !== filterBattalion) return false;
    if (search && !org.name.toLowerCase().includes(search.toLowerCase()) && !org.city.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  if (!canAccess) {
    return (
      <div className="max-w-md mx-auto p-6 my-12 bg-white rounded-2xl border border-red-100 shadow-sm text-center">
        <ShieldAlert className="w-12 h-12 text-red-500 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-gray-800">Acesso Restrito ao Painel do Supervisor</h2>
        <p className="text-sm text-gray-600 mt-2 mb-6">
          O seu perfil de acesso atual (<strong>{currentUser.role === 'fiscal' ? 'Fiscal de Dia' : 'Usuário Sem Acesso'}</strong>) não possui permissão para acessar o Painel do Supervisor Operacional.
        </p>
        <Link href="/relatorio-operacional" className="inline-flex items-center justify-center px-5 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-medium hover:bg-blue-700 transition-colors">
          Ir para Painel do Fiscal de Dia
        </Link>
      </div>
    );
  }

  // ==========================================
  // AGGREGATED CALCULATIONS FOR OVERVIEW (KPIs)
  // ==========================================
  let totalOrgs = orgList.length;
  let countEnviados = 0;
  let countAguardando = 0;
  let countPendentes = 0;

  let totalEfetivoPrevisto = 0;
  let totalEfetivoPresente = 0;
  let totalEfetivoAfastado = 0;

  let totalVtr = 0;
  let totalVtrOp = 0;
  let totalVtrBaix = 0;

  let totalEquip = 0;
  let totalEquipOp = 0;
  let totalEquipRes = 0;
  let totalEquipBx = 0;

  let totalOcorrencias = 0;
  let totalResgate = 0;
  let totalSOS = 0;
  let totalDirso = 0;
  let totalIncendio = 0;

  const getTrafficLightStatusForOrg = (orgId: string, report: any) => {
    const isFiscalOnline = personnelList.some(
      (p) => p.unidadeId === orgId && p.role === "fiscal" && onlineFiscals.includes(p.id)
    );
    const baseStatus = getTrafficLightStatus(report);
    if (baseStatus !== "green" && isFiscalOnline) {
      return "yellow";
    }
    return baseStatus;
  };

  orgList.forEach(org => {
    let r = getReportForOrg(org.id);
    const status = getTrafficLightStatusForOrg(org.id, r);
    
    if (status === 'green') countEnviados++;
    else if (status === 'yellow') countAguardando++;
    else countPendentes++;

    const prevR = prevReports.find(prev => prev.organization_id === org.id);
    const isConfirmed = r && (r.status === 'completed' || r.status === 'verified');
    
    // For equipment and vehicles, we fallback to previous cycle if current is not confirmed
    const equipmentSource = (isConfirmed ? r?.equipment : (r?.equipment || prevR?.equipment)) || [];
    const vehiclesSource = (isConfirmed ? r?.vehicles : (r?.vehicles || prevR?.vehicles)) || [];

    if (r) {
      // Efetivo calculation (NEVER fallback)
      if (r.personnel && r.personnel.length > 0) {
        if (r.personnel[0].is_present !== undefined) {
          totalEfetivoPrevisto += r.personnel.length;
          totalEfetivoPresente += r.personnel.filter((p: any) => p.is_present).length;
          totalEfetivoAfastado += r.personnel.filter((p: any) => p.is_absent).length;
        } else {
          const rawTotal = (Number(r.personnel[0].sos || 0) + Number(r.personnel[0].salvamento || 0) + Number(r.personnel[0].dirso || 0));
          const afas = Number(r.personnel[0].afastado || 0);
          const pres = Math.max(0, rawTotal - afas);
          
          totalEfetivoPrevisto += rawTotal;
          totalEfetivoPresente += pres;
          totalEfetivoAfastado += afas;
        }
      }

      // Occurrences calculation (NEVER fallback)
      if (r.occurrences) {
        const resg = Number(r.occurrences.rescue_count || 0);
        const sos = Number(r.occurrences.sos_count || 0);
        const dir = Number(r.occurrences.dirso_count || 0);
        const inc = Number(r.occurrences.wildfire_count || 0) + Number(r.occurrences.dirso_wildfire_count || 0);
        
        totalResgate += resg;
        totalSOS += sos;
        totalDirso += dir;
        totalIncendio += inc;
        totalOcorrencias += (resg + sos + dir + inc);
      }
    }
    
    // Vehicles calculation (WITH fallback)
    if (vehiclesSource && Array.isArray(vehiclesSource)) {
      totalVtr += vehiclesSource.length;
      totalVtrOp += vehiclesSource.filter((v: any) => v.is_operational).length;
      totalVtrBaix += vehiclesSource.filter((v: any) => !v.is_operational).length;
    }

    // Equipment calculation (WITH fallback)
    if (equipmentSource && Array.isArray(equipmentSource)) {
      equipmentSource.forEach((e: any) => {
        totalEquip += Number(e.qty_total || 0);
        totalEquipOp += Number(e.qty_operational || 0);
        totalEquipRes += Number(e.qty_in_reserve || 0);
        totalEquipBx += Number(e.qty_lowered || 0);
      });
    }
  });

  const percentFill = totalOrgs > 0 ? Math.round((countEnviados / totalOrgs) * 100) : 0;
  const percentVtrOp = totalVtr > 0 ? Math.round((totalVtrOp / totalVtr) * 100) : 0;
  const percentEquipOp = totalEquip > 0 ? Math.round((totalEquipOp / totalEquip) * 100) : 0;

  // ==========================================
  // WHATSAPP REPORT GENERATOR (MODELO 4º & 6º BBM)
  // ==========================================
  const generateWhatsApp = () => {
    const cleanWarName = (name: string | undefined | null) => {
      if (!name) return "";
      return name
        .replace(/\s*\([^)]*\)/gi, "") // Removes (Adm), (Admin), (Fiscal), (Supervisor), etc.
        .replace(/\s*-\s*(Adm|Admin|Fiscal|Supervisor)/gi, "")
        .trim();
    };

    // Calculate Day of Week
    const dateParts = date.split('-');
    const year = Number(dateParts[0]);
    const month = Number(dateParts[1]) - 1;
    const day = Number(dateParts[2]);
    const d = new Date(year, month, day);
    const daysOfWeek = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
    const dayOfWeekStr = daysOfWeek[d.getDay()] || 'Sexta-feira';
    const formattedDateStr = `${dateParts[2]}/${dateParts[1]}/${dateParts[0]}`;

    const rawSupervisorName = supervisorName || currentUser.nomeGuerra || 'MAJ BM PRADO';
    const supervisorCleanName = cleanWarName(rawSupervisorName) || 'MAJ BM PRADO';
    const supervisorPhone = currentUser.whatsapp ? currentUser.whatsapp : '(88) 99999-8800';

    let obmsWithDesencarceradorCount = 0;
    let totalEpraCount = 0;

    const epraDistribution: { name: string; city: string; epra: number; cilindros: number }[] = [];
    const forestDistribution: { name: string; city: string; motosoprador: number; motosserra: number; bombaCostal: number }[] = [];
    const vtrsByCompany: { name: string; city: string; opList: string[]; baixList: string[] }[] = [];
    const fiscalsList: { name: string; city: string; fiscalName: string; phone: string }[] = [];
    const obmObservations: string[] = [];

    filteredOrgs.forEach(org => {
      const report = getReportForOrg(org.id);
      const prevReport = prevReports.find(r => r.organization_id === org.id);
      const isConfirmed = report && (report.status === 'completed' || report.status === 'verified');
      
      const equipmentSource = (isConfirmed ? report?.equipment : (report?.equipment || prevReport?.equipment)) || [];
      const vehiclesSource = (isConfirmed ? report?.vehicles : (report?.vehicles || prevReport?.vehicles)) || [];

      const shortCity = org.city || org.name.split('/')[0];

      // Equipment extraction
      let hasDesen = false;
      let epraQty = 0;
      let cilindrosQty = 0;
      let motosopradorQty = 0;
      let motosserraQty = 0;
      let bombaCostalQty = 0;

      if (equipmentSource && Array.isArray(equipmentSource)) {
        equipmentSource.forEach((e: any) => {
          const nameLower = (e.name || '').toLowerCase();
          const opQty = Number(e.qty_operational !== undefined ? e.qty_operational : (e.qty_total || 0));

          if (nameLower.includes('desencarcerador')) {
            if (opQty > 0 || Number(e.qty_total || 0) > 0) hasDesen = true;
          }
          if (nameLower.includes('epra') && !nameLower.includes('cilindro')) {
            epraQty += opQty;
          }
          if (nameLower.includes('cilindro')) {
            cilindrosQty += opQty;
          }
          if (nameLower.includes('motosoprador') || nameLower.includes('soprador')) {
            motosopradorQty += opQty;
          }
          if (nameLower.includes('motosserra') || nameLower.includes('serra')) {
            motosserraQty += opQty;
          }
          if (nameLower.includes('bomba') || nameLower.includes('costal')) {
            bombaCostalQty += opQty;
          }
        });
      } else {
        // Standard defaults if report not initiated yet
        epraQty = 2;
        motosserraQty = 1;
      }

      if (hasDesen) obmsWithDesencarceradorCount++;
      totalEpraCount += epraQty;

      epraDistribution.push({
        name: org.name,
        city: shortCity,
        epra: epraQty,
        cilindros: cilindrosQty
      });

      forestDistribution.push({
        name: org.name,
        city: shortCity,
        motosoprador: motosopradorQty,
        motosserra: motosserraQty,
        bombaCostal: bombaCostalQty
      });

      // Viaturas por Companhia
      const opVtrs: string[] = [];
      const baixVtrs: string[] = [];

      if (vehiclesSource && Array.isArray(vehiclesSource)) {
        vehiclesSource.forEach((v: any) => {
          const prefix = v.prefix || v.name || 'VTR';
          if (v.is_operational) {
            opVtrs.push(prefix);
          } else {
            baixVtrs.push(`${prefix} baixada`);
          }
        });
      } else {
        const catalogVtrs = VEHICLES.filter(v => v.organization_id === org.id);
        catalogVtrs.forEach(v => opVtrs.push(v.prefix));
      }

      vtrsByCompany.push({
        name: org.name,
        city: shortCity,
        opList: opVtrs,
        baixList: baixVtrs
      });

      // Fiscais de Serviço
      let fiscalClean = 'Aguardando confirmação';
      let phoneStr = '';
      if (isConfirmed && report?.fiscal_name) {
        fiscalClean = cleanWarName(report.fiscal_name);
        const fiscalPerson = personnelList.find((p: any) => p.unidadeId === org.id || cleanWarName(p.nomeGuerra) === fiscalClean);
        phoneStr = fiscalPerson?.whatsapp || '(88) 99900-0000';
      }

      fiscalsList.push({
        name: org.name,
        city: shortCity,
        fiscalName: fiscalClean,
        phone: phoneStr
      });

      // Observações
      if (isConfirmed && report?.general_observations && report.general_observations.trim().length > 0) {
        obmObservations.push(`${shortCity}: ${report.general_observations.trim()}`);
      }
    });

    let text = `🚨 *RESUMO OPERACIONAL – 4º e 6º BBM*\n`;
    text += `📅 *Serviço:* ${formattedDateStr} (${dayOfWeekStr})\n\n`;

    text += `👨‍✈️ *Supervisor de Operações do 4º e 6º BBM:* ${supervisorCleanName} 📞 ${supervisorPhone}\n\n`;

    text += `✅ *Levantamento operacional concluído com informações das Companhias do 4º e 6º BBM.*\n\n`;

    text += `👨‍🚒 *BBMM de serviço:* ${String(totalEfetivoPresente).padStart(2, '0')} / *Afastados:* ${String(totalEfetivoAfastado).padStart(2, '0')}\n`;
    text += `🚒 *Viaturas:* Operacionais ${String(totalVtrOp).padStart(2, '0')}; Baixadas ${String(totalVtrBaix).padStart(2, '0')}\n\n`;

    text += `⚙️ *Materiais Operacionais:*\n\n`;

    text += `🛠 *Desencarceradores:* ${String(obmsWithDesencarceradorCount).padStart(2, '0')} Companhias possuem equipamento.\n\n`;

    text += `🌲 *Distribuição Florestal:*\n`;
    let sumMotosoprador = 0;
    let sumMotosserra = 0;
    let sumBombaCostal = 0;
    forestDistribution.forEach(item => {
      sumMotosoprador += item.motosoprador;
      sumMotosserra += item.motosserra;
      sumBombaCostal += item.bombaCostal;
      text += `• ${item.city}: Motosoprador ${String(item.motosoprador).padStart(2, '0')}; Motosserra ${String(item.motosserra).padStart(2, '0')}; Bomba Costal ${String(item.bombaCostal).padStart(2, '0')}\n`;
    });
    text += `• TOTAL: Motosoprador ${String(sumMotosoprador).padStart(2, '0')}; Motosserra ${String(sumMotosserra).padStart(2, '0')}; Bomba Costal ${String(sumBombaCostal).padStart(2, '0')}\n`;
    text += `\n`;

    text += `🫁 *Distribuição EPRA:*\n`;
    let sumEpra = 0;
    let sumCilindros = 0;
    epraDistribution.forEach(item => {
      sumEpra += item.epra;
      sumCilindros += item.cilindros;
      text += `• ${item.city}: EPRA ${String(item.epra).padStart(2, '0')}; Cilindros Extras ${String(item.cilindros).padStart(2, '0')}\n`;
    });
    text += `• TOTAL: EPRA ${String(sumEpra).padStart(2, '0')}; Cilindros EXTRA ${String(sumCilindros).padStart(2, '0')}\n`;
    text += `\n`;

    text += `🚒 *Viaturas por Companhia:*\n`;
    vtrsByCompany.forEach(item => {
      const allVehicles = [...item.opList, ...item.baixList];
      text += `• ${item.city}: ${allVehicles.length > 0 ? allVehicles.join(', ') : 'Nenhuma VTR cadastrada'}\n`;
    });
    text += `\n`;

    text += `👮 *Fiscais de Serviço:*\n`;
    fiscalsList.forEach(item => {
      if (item.phone) {
        text += `• ${item.city} – ${item.fiscalName} 📞 ${item.phone}\n`;
      } else {
        text += `• ${item.city} – ${item.fiscalName}\n`;
      }
    });
    text += `\n`;

    if (obmObservations.length > 0) {
      text += `📌 *Observação:* ${obmObservations.join(' | ')}\n\n`;
    } else {
      text += `📌 *Observação:* Unidades do 4º BBM e 6º BBM operando sem alterações críticas.\n\n`;
    }

    text += `⚠️ *Orientação Operacional:* Em caso de ocorrência de maior porte, com necessidade de apoio ou coordenação do escalão superior, informar imediatamente ao Supervisor de Operações do 4º e 6º BBM – ${supervisorCleanName}.\n\n`;

    text += `📌 *Situação Geral:* Levantamento operacional atualizado e consolidado, conforme diretrizes do Comando, sendo as informações repassadas aos Comandantes dos Batalhões para conhecimento.`;

    navigator.clipboard.writeText(text);
    alert("Resumo Operacional (4º & 6º BBM) copiado para a área de transferência!");
  };

  // Helper for text spell correction and formatting
  const correctTextSpelling = (input: string | undefined | null): string => {
    if (!input) return "";
    let t = input.trim();
    if (!t) return "";

    const replacements: [RegExp, string][] = [
      [/\bocorrencia\b/gi, "ocorrência"],
      [/\bocorrencias\b/gi, "ocorrências"],
      [/\bvitima\b/gi, "vítima"],
      [/\bvitimas\b/gi, "vítimas"],
      [/\bincendio\b/gi, "incêndio"],
      [/\bincendios\b/gi, "incêndios"],
      [/\bveiculo\b/gi, "veículo"],
      [/\bveiculos\b/gi, "veículos"],
      [/\bguarnicao\b/gi, "guarnição"],
      [/\bguarnicoes\b/gi, "guarnições"],
      [/\batendimento\b/gi, "atendimento"],
      [/\batendimentos\b/gi, "atendimentos"],
      [/\bvtr\b/gi, "VTR"],
      [/\bvtrs\b/gi, "VTRs"],
      [/\bobm\b/gi, "OBM"],
      [/\bobms\b/gi, "OBMs"],
      [/\bbbm\b/gi, "BBM"],
      [/\bciops\b/gi, "CIOPS"],
      [/\bsamu\b/gi, "SAMU"],
      [/\bupa\b/gi, "UPA"],
      [/\biml\b/gi, "IML"],
      [/\bpmce\b/gi, "PMCE"],
      [/\bprf\b/gi, "PRF"],
      [/\bnao\b/gi, "não"],
      [/\bpressao\b/gi, "pressão"],
      [/\boperacao\b/gi, "operação"],
      [/\balteracao\b/gi, "alteração"],
      [/\balteracoes\b/gi, "alterações"],
      [/\bservico\b/gi, "serviço"],
      [/\bsituacao\b/gi, "situação"],
      [/\bmanutencao\b/gi, "manutenção"],
      [/\bbaixada\b/gi, "baixada"],
      [/\bbaixadas\b/gi, "baixadas"],
      [/\bsem alteracoes\b/gi, "Sem alterações"],
      [/\bsem alteracao\b/gi, "Sem alteração"],
      [/\bflorestal\b/gi, "florestal"],
      [/\bdesencarcerador\b/gi, "desencarcerador"],
      [/\bmotosserra\b/gi, "motosserra"],
      [/\bmotosoprador\b/gi, "motosoprador"],
      [/\bepra\b/gi, "EPRA"],
      [/\bconclusao\b/gi, "conclusão"],
      [/\brelevancia\b/gi, "relevância"]
    ];

    replacements.forEach(([regex, replacement]) => {
      t = t.replace(regex, replacement);
    });

    t = t.replace(/(^\s*|[.!?]\s+)([a-zà-ú])/g, (m, p1, p2) => p1 + p2.toUpperCase());
    t = t.replace(/\s+/g, ' ').replace(/\s+([,.!?;:])(?=\s|$)/g, '$1');

    if (!/[.!?:)]$/.test(t)) {
      t += '.';
    }

    return t;
  };

  // ==========================================
  // FORMATTED TEXT REPORT GENERATOR FOR EDITORS
  // ==========================================
  const generateTextReport = () => {
    const cleanWarName = (name: string | undefined | null) => {
      if (!name) return "";
      return name
        .replace(/\s*\([^)]*\)/gi, "")
        .replace(/\s*-\s*(Adm|Admin|Fiscal|Supervisor)/gi, "")
        .trim();
    };

    const dateParts = date.split('-');
    const formattedDateStr = `${dateParts[2]}/${dateParts[1]}/${dateParts[0]}`;
    const d = new Date(Number(dateParts[0]), Number(dateParts[1]) - 1, Number(dateParts[2]));
    const daysOfWeek = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
    const dayOfWeekStr = daysOfWeek[d.getDay()] || 'Sexta-feira';

    const rawSupervisorName = supervisorName || currentUser.nomeGuerra || 'MAJ BM PRADO';
    const supervisorCleanName = cleanWarName(rawSupervisorName) || 'MAJ BM PRADO';
    const supervisorPhone = currentUser.whatsapp || '(88) 99999-8800';

    let r = `================================================================================\n`;
    r += `           CORPO DE BOMBEIROS MILITAR DO CEARÁ — CBMCE\n`;
    r += `            COMANDO DE BOMBEIROS DO INTERIOR (CBI)\n`;
    r += `       SUPERVISÃO OPERACIONAL DO 4º BBM E 6º BBM\n`;
    r += `================================================================================\n\n`;

    r += `📋 RELATÓRIO CONSOLIDADO DO MAPA DIÁRIO DE SERVIÇO (Relatório Operacional)\n`;
    r += `Data do Serviço: ${formattedDateStr} (${dayOfWeekStr})\n`;
    r += `Supervisor de Operações: ${supervisorCleanName} 📞 ${supervisorPhone}\n`;
    r += `Status das OBMs: ${countEnviados} de ${totalOrgs} relatórios enviados (${percentFill}% concluído)\n\n`;

    r += `--------------------------------------------------------------------------------\n`;
    r += `1. PANORAMA EXECUTIVO DO PLANTÃO\n`;
    r += `--------------------------------------------------------------------------------\n`;
    r += `• Efetivo Militar: ${totalEfetivoPresente} Presentes | ${totalEfetivoAfastado} Afastados | ${totalEfetivoPrevisto} Previstos\n`;
    r += `• Frota de Viaturas: ${totalVtrOp} Operacionais | ${totalVtrBaix} Baixadas (Total: ${totalVtr})\n`;
    r += `• Taxa de Operatividade da Frota: ${percentVtrOp}%\n`;
    r += `• Atendimentos Totais: ${totalOcorrencias} ocorrências registradas no plantão\n\n`;

    r += `--------------------------------------------------------------------------------\n`;
    r += `2. FISCAIS DE SERVIÇO E CONTATOS POR UNIDADE\n`;
    r += `--------------------------------------------------------------------------------\n`;
    filteredOrgs.forEach(org => {
      const report = getReportForOrg(org.id);
      const prevReport = prevReports.find(r => r.organization_id === org.id);
      const isConfirmed = report && (report.status === 'completed' || report.status === 'verified');
      
      const shortCity = org.city || org.name.split('/')[0];
      
      let fiscalClean = 'Aguardando confirmação';
      let phoneStr = '';
      if (isConfirmed && report?.fiscal_name) {
        fiscalClean = cleanWarName(report.fiscal_name);
        const fiscalPerson = personnelList.find((p: any) => p.unidadeId === org.id || cleanWarName(p.nomeGuerra) === fiscalClean);
        phoneStr = fiscalPerson?.whatsapp || '(88) 99900-0000';
      }

      r += `• ${org.name} (${shortCity}) — Fiscal: ${fiscalClean} ${phoneStr ? '📞 ' + phoneStr : ''}\n`;
    });
    r += `\n`;

    r += `--------------------------------------------------------------------------------\n`;
    r += `3. FROTA DE VIATURAS POR UNIDADE\n`;
    r += `--------------------------------------------------------------------------------\n`;
    filteredOrgs.forEach(org => {
      const report = getReportForOrg(org.id);
      const prevReport = prevReports.find(r => r.organization_id === org.id);
      const isConfirmed = report && (report.status === 'completed' || report.status === 'verified');
      const vehiclesSource = (isConfirmed ? report?.vehicles : (report?.vehicles || prevReport?.vehicles)) || [];

      const shortCity = org.city || org.name.split('/')[0];
      const opVtrs: string[] = [];
      const baixVtrs: string[] = [];
      if (vehiclesSource && Array.isArray(vehiclesSource)) {
        vehiclesSource.forEach((v: any) => {
          const prefix = v.prefix || v.name || 'VTR';
          if (v.is_operational) opVtrs.push(prefix);
          else baixVtrs.push(`${prefix} (BAIXADA)`);
        });
      } else {
        const catalogVtrs = VEHICLES.filter(v => v.organization_id === org.id);
        catalogVtrs.forEach(v => opVtrs.push(v.prefix));
      }
      const allVtrs = [...opVtrs, ...baixVtrs];
      r += `• ${shortCity}: ${allVtrs.length > 0 ? allVtrs.join(', ') : 'Sem viaturas registradas'}\n`;
    });
    r += `\n`;

    r += `--------------------------------------------------------------------------------\n`;
    r += `4. INVENTÁRIO DE MATERIAIS OPERACIONAIS\n`;
    r += `--------------------------------------------------------------------------------\n`;
    r += `[Equipamentos EPRA]\n`;
    let sumEpra = 0;
    let sumCilindros = 0;
    filteredOrgs.forEach(org => {
      const report = getReportForOrg(org.id);
      const prevReport = prevReports.find(r => r.organization_id === org.id);
      const isConfirmed = report && (report.status === 'completed' || report.status === 'verified');
      const equipmentSource = (isConfirmed ? report?.equipment : (report?.equipment || prevReport?.equipment)) || [];

      const shortCity = org.city || org.name.split('/')[0];
      let epra = 0, cilindros = 0;
      if (equipmentSource && Array.isArray(equipmentSource)) {
        equipmentSource.forEach((e: any) => {
          const nameLower = (e.name || '').toLowerCase();
          const opQty = Number(e.qty_operational !== undefined ? e.qty_operational : (e.qty_total || 0));
          if (nameLower.includes('epra') && !nameLower.includes('cilindro')) epra += opQty;
          if (nameLower.includes('cilindro')) cilindros += opQty;
        });
      } else {
        epra = 2;
      }
      sumEpra += epra;
      sumCilindros += cilindros;
      r += `• ${shortCity}: EPRA ${String(epra).padStart(2, '0')}; Cilindros Extras ${String(cilindros).padStart(2, '0')}\n`;
    });
    r += `• TOTAL CONSOLIDADO: EPRA ${String(sumEpra).padStart(2, '0')}; Cilindros EXTRA ${String(sumCilindros).padStart(2, '0')}\n\n`;

    r += `[Equipamentos Florestais]\n`;
    let sumMotosoprador = 0;
    let sumMotosserra = 0;
    let sumBombaCostal = 0;
    filteredOrgs.forEach(org => {
      const report = getReportForOrg(org.id);
      const prevReport = prevReports.find(r => r.organization_id === org.id);
      const isConfirmed = report && (report.status === 'completed' || report.status === 'verified');
      const equipmentSource = (isConfirmed ? report?.equipment : (report?.equipment || prevReport?.equipment)) || [];

      const shortCity = org.city || org.name.split('/')[0];
      let motosoprador = 0, motosserra = 0, bombaCostal = 0;
      if (equipmentSource && Array.isArray(equipmentSource)) {
        equipmentSource.forEach((e: any) => {
          const nameLower = (e.name || '').toLowerCase();
          const opQty = Number(e.qty_operational !== undefined ? e.qty_operational : (e.qty_total || 0));
          if (nameLower.includes('motosoprador') || nameLower.includes('soprador')) motosoprador += opQty;
          if (nameLower.includes('motosserra') || nameLower.includes('serra')) motosserra += opQty;
          if (nameLower.includes('bomba') || nameLower.includes('costal')) bombaCostal += opQty;
        });
      } else {
        motosserra = 1;
      }
      sumMotosoprador += motosoprador;
      sumMotosserra += motosserra;
      sumBombaCostal += bombaCostal;
      r += `• ${shortCity}: Motosoprador ${String(motosoprador).padStart(2, '0')}; Motosserra ${String(motosserra).padStart(2, '0')}; Bomba Costal ${String(bombaCostal).padStart(2, '0')}\n`;
    });
    r += `• TOTAL CONSOLIDADO: Motosoprador ${String(sumMotosoprador).padStart(2, '0')}; Motosserra ${String(sumMotosserra).padStart(2, '0')}; Bomba Costal ${String(sumBombaCostal).padStart(2, '0')}\n\n`;

    r += `--------------------------------------------------------------------------------\n`;
    r += `5. ESTATÍSTICA DE OCORRÊNCIAS POR OBM (RESUMO NUMÉRICO)\n`;
    r += `--------------------------------------------------------------------------------\n`;
    let gSalv = 0, gSos = 0, gDirso = 0, gWildfire = 0;
    filteredOrgs.forEach(org => {
      const report = getReportForOrg(org.id);
      const shortCity = org.city || org.name.split('/')[0];
      const salv = Number(report?.occurrences?.rescue_count || 0);
      const sos = Number(report?.occurrences?.sos_count || 0);
      const dirso = Number(report?.occurrences?.dirso_count || 0);
      const wild = (Number(report?.occurrences?.wildfire_count) || 0) + (Number(report?.occurrences?.dirso_wildfire_count) || 0);
      const subtotal = salv + sos + dirso;
      gSalv += salv; gSos += sos; gDirso += dirso; gWildfire += wild;
      r += `• ${shortCity}: Salvamento: ${salv} | SOS/Incêndio: ${sos} | DIRSO: ${dirso} (Desses, Inc. Florestais: ${wild}) -> Total: ${subtotal}\n`;
    });
    r += `• TOTAL GERAL DE OCORRÊNCIAS: ${gSalv + gSos + gDirso} (Salvamento: ${gSalv} | SOS/Incêndio: ${gSos} | DIRSO: ${gDirso} | Inc. Florestais: ${gWildfire})\n\n`;

    r += `--------------------------------------------------------------------------------\n`;
    r += `6. OCORRÊNCIAS DE MAIOR RELEVÂNCIA (DETALHAMENTO)\n`;
    r += `--------------------------------------------------------------------------------\n`;
    let hasRelevant = false;
    filteredOrgs.forEach(org => {
      const report = getReportForOrg(org.id);
      const shortCity = org.city || org.name.split('/')[0];
      if (report?.occurrences?.relevant_occurrences && report.occurrences.relevant_occurrences.length > 0) {
        report.occurrences.relevant_occurrences.forEach((occ: any) => {
          hasRelevant = true;
          r += `[${shortCity.toUpperCase()} - Ocorrência Nº ${occ.number || 'S/N'}]\n`;
          r += `  • Natureza: ${correctTextSpelling(occ.nature) || 'Não informada'}\n`;
          r += `  • Horários: Saída ${occ.departure_time || '--:--'} | Chegada Local ${occ.arrival_time || '--:--'} | Retorno ${occ.return_time || '--:--'}\n`;
          r += `  • Local: ${correctTextSpelling(occ.location) || 'Não informado'}\n`;
          if (occ.observations) {
            r += `  • Histórico/Descrição: ${correctTextSpelling(occ.observations)}\n`;
          }
          r += `\n`;
        });
      }
    });
    if (!hasRelevant) {
      r += `Sem ocorrências de maior relevância registradas no plantão.\n\n`;
    }

    r += `--------------------------------------------------------------------------------\n`;
    r += `7. OBSERVAÇÕES GERAIS E REGISTROS DAS UNIDADES\n`;
    r += `--------------------------------------------------------------------------------\n`;
    let hasObs = false;
    filteredOrgs.forEach(org => {
      const report = getReportForOrg(org.id);
      const shortCity = org.city || org.name.split('/')[0];
      if (report?.general_observations && report.general_observations.trim().length > 0) {
        hasObs = true;
        r += `• ${shortCity}: ${correctTextSpelling(report.general_observations)}\n`;
      }
    });
    if (!hasObs) {
      r += `Unidades do 4º BBM e 6º BBM operando sem alterações técnicas ou administrativas registradas.\n`;
    }
    r += `\n`;

    r += `--------------------------------------------------------------------------------\n`;
    r += `8. DIRECTIVAS E ORIENTAÇÕES OPERACIONAIS\n`;
    r += `--------------------------------------------------------------------------------\n`;
    r += `⚠️ Orientação Operacional: Em caso de ocorrência de maior porte, com necessidade de apoio ou coordenação do escalão superior, informar imediatamente ao Supervisor de Operações do 4º e 6º BBM – ${supervisorCleanName} 📞 ${supervisorPhone}.\n\n`;
    r += `📌 Situação Geral: Levantamento operacional consolidado e encaminhado ao Comandante do Batalhão para conhecimento e providências.\n`;
    r += `================================================================================\n`;

    navigator.clipboard.writeText(r);
    alert("Relatório consolidado formatado copiado para a área de transferência!");
  };

  // ==========================================
  // PDF REPORT GENERATOR
  // ==========================================
  const generatePDF = () => {
    const doc = new jsPDF();
    const formattedDate = date.split('-').reverse().join('/');

    // Header
    doc.setFillColor(30, 41, 59); // Slate-800
    doc.rect(0, 0, 210, 30, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text("CORPO DE BOMBEIROS MILITAR DO CEARÁ", 105, 12, { align: "center" });

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(`ComandoWeb — RELATÓRIO DO SUPERVISOR OPERACIONAL | DATA: ${formattedDate}`, 105, 20, { align: "center" });

    doc.setFontSize(8);
    doc.text(`Emitido por: ${currentUser.nomeGuerra} | ${new Date().toLocaleTimeString()}`, 105, 26, { align: "center" });

    let currentY = 38;

    // Executive Summary Table
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.text("1. PANORAMA GERAL DO PLANTÃO OPERACIONAL", 14, currentY);
    currentY += 4;

    const summaryData = [
      ["OBMs Respondidas", `${countEnviados} de ${totalOrgs} (${percentFill}%)`],
      ["Status das OBMs", `${countEnviados} Concluídas / ${countAguardando} Aguardando / ${countPendentes} Pendentes`],
      ["Efetivo Total", `Presente: ${totalEfetivoPresente} | Afastado: ${totalEfetivoAfastado} | Previsto: ${totalEfetivoPrevisto}`],
      ["Frota de Viaturas", `${totalVtrOp} Operacionais / ${totalVtrBaix} Baixadas (${percentVtrOp}% Operatividade)`],
      ["Equipamentos", `${totalEquipOp} Operacionais / ${totalEquipBx} Baixados / ${totalEquipRes} Reserva`],
      ["Atendimentos/Ocorrências", `Total: ${totalOcorrencias} (Salvamento: ${totalResgate}, Incêndio/SOS: ${totalSOS}, DIRSO: ${totalDirso})`]
    ];

    (doc as any).autoTable({
      startY: currentY,
      head: [["Indicador Operacional", "Situação Consolidada"]],
      body: summaryData,
      theme: "striped",
      headStyles: { fillColor: [37, 99, 235], fontSize: 9, fontStyle: "bold" },
      bodyStyles: { fontSize: 8 },
      margin: { left: 14, right: 14 }
    });

    currentY = (doc as any).lastAutoTable.finalY + 10;

    // Detailed OBM Breakdown Table
    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.text("2. RESUMO OPERACIONAL POR UNIDADE (OBM)", 14, currentY);
    currentY += 4;

    const obmTableRows: any[] = [];

    filteredOrgs.forEach(org => {
      const r = getReportForOrg(org.id);
      const prevReport = prevReports.find(p => p.organization_id === org.id);
      const isConfirmed = r && (r.status === 'completed' || r.status === 'verified');
      const vehiclesSource = (isConfirmed ? r?.vehicles : (r?.vehicles || prevReport?.vehicles)) || [];

      if (!r) {
        const vtrOpFallback = vehiclesSource?.filter((v: any) => v.is_operational).length || 0;
        const vtrBaixFallback = vehiclesSource?.filter((v: any) => !v.is_operational).length || 0;

        obmTableRows.push([
          org.name,
          org.battalion,
          "Sem Relatório Operacional",
          "N/I",
          "0 / 0",
          `${vtrOpFallback} op / ${vtrBaixFallback} bx`,
          "0",
          "Sem dados registrados"
        ]);
        return;
      }

      const vtrOp = vehiclesSource?.filter((v: any) => v.is_operational).length || 0;
      const vtrBaix = vehiclesSource?.filter((v: any) => !v.is_operational).length || 0;
      
      let pres = 0, afas = 0;
      if (r.personnel && r.personnel.length > 0) {
        if (r.personnel[0].is_present !== undefined) {
           pres = r.personnel.filter((p: any) => p.is_present).length;
           afas = r.personnel.filter((p: any) => p.is_absent).length;
        } else {
           afas = r.personnel[0].afastado || 0;
           pres = Math.max(0, (r.personnel[0].sos || 0) + (r.personnel[0].salvamento || 0) + (r.personnel[0].dirso || 0) - afas);
        }
      }

      const occTotal = Number(r.occurrences?.rescue_count || 0) + Number(r.occurrences?.sos_count || 0) + Number(r.occurrences?.dirso_count || 0);
      const obs = r.general_observations || "Sem observações";

      obmTableRows.push([
        org.name,
        org.battalion,
        r.status === 'completed' || r.status === 'verified' ? 'Concluído' : 'Em Preenchimento',
        r.fiscal_name || 'Não informado',
        `${pres} / ${afas}`,
        `${vtrOp} op / ${vtrBaix} bx`,
        `${occTotal}`,
        obs.length > 45 ? obs.substring(0, 42) + '...' : obs
      ]);
    });

    (doc as any).autoTable({
      startY: currentY,
      head: [["Unidade", "Batalhão", "Status", "Fiscal de Dia", "Pres / Afas", "VTRs", "Ocorr.", "Observações"]],
      body: obmTableRows,
      theme: "grid",
      headStyles: { fillColor: [51, 65, 85], fontSize: 8, fontStyle: "bold" },
      bodyStyles: { fontSize: 7 },
      margin: { left: 14, right: 14 }
    });

    currentY = (doc as any).lastAutoTable.finalY + 10;

    // Relevant Occurrences Table
    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.text("3. OCORRÊNCIAS DE MAIOR RELEVÂNCIA REGISTRADAS", 14, currentY);
    currentY += 4;

    const relevantOccRows: any[] = [];
    filteredOrgs.forEach(org => {
      const r = getReportForOrg(org.id);
      if (r && r.occurrences?.relevant_occurrences && r.occurrences.relevant_occurrences.length > 0) {
        r.occurrences.relevant_occurrences.forEach((occ: any) => {
          relevantOccRows.push([
            org.name,
            occ.number || 'S/N',
            occ.nature || 'N/I',
            `${occ.departure_time || '-'} / ${occ.arrival_time || '-'}`,
            occ.location || 'N/I',
            occ.observations || '-'
          ]);
        });
      }
    });

    if (relevantOccRows.length > 0) {
      (doc as any).autoTable({
        startY: currentY,
        head: [["Unidade", "Nº Ocorr.", "Natureza", "Saída / Chegada", "Local", "Observações"]],
        body: relevantOccRows,
        theme: "striped",
        headStyles: { fillColor: [220, 38, 38], fontSize: 8, fontStyle: "bold" },
        bodyStyles: { fontSize: 7 },
        margin: { left: 14, right: 14 }
      });
    } else {
      doc.setFontSize(8);
      doc.setFont("helvetica", "italic");
      doc.setTextColor(100, 116, 139);
      doc.text("Nenhuma ocorrência de maior relevância detalhada no plantão.", 14, currentY + 4);
    }

    doc.save(`relatorio_supervisor_${date}.pdf`);
  };

  const toggleOrgExpanded = (id: string) => {
    setExpandedOrgs(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  return (
    <div className="max-w-6xl mx-auto p-4 pb-16">
      {/* Replace Supervisor Modal */}
      {showReplaceModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl p-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center shrink-0">
                <RefreshCw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-gray-800">Passar Serviço / Deixar Função</h3>
                <p className="text-xs text-gray-500">Confirmar saída da função de Supervisor de Operações</p>
              </div>
            </div>
            
            <div className="mb-6 p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <div className="text-xs text-gray-600 font-medium">
                Militar Conectado:
              </div>
              <div className="text-sm font-bold text-blue-900 flex items-center gap-2">
                <Shield className="w-4 h-4 text-blue-600" />
                {currentUser.nomeGuerra}
                {currentUser.postoGrad && <span className="text-xs font-normal text-gray-500">({currentUser.postoGrad})</span>}
              </div>
              <p className="text-[11px] text-gray-600 pt-1">
                Ao confirmar, você <strong>deixará de ser o Supervisor de Operações responsável</strong> pelo 4º e 6º BBM para o ciclo do dia <strong>{selectedDate}</strong>.
              </p>
              <p className="text-[11px] text-amber-800 bg-amber-50 p-2 rounded border border-amber-200 mt-2">
                ⚠️ O sistema passará o serviço e encerrará sua sessão. Quando o novo operador fizer login e acessar este painel, o nome dele será registrado automaticamente.
              </p>
            </div>

            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setShowReplaceModal(false)}
                className="px-5 py-2.5 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl border border-gray-200 transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={confirmReplaceSupervisor}
                className="px-5 py-2.5 text-xs font-semibold bg-amber-500 text-white hover:bg-amber-600 rounded-xl transition-colors flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <CheckCircle2 className="w-4 h-4" /> Confirmar e Passar Serviço
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Header Navigation */}
      <div className="mb-4 flex items-center gap-4">
        <Link href="/" className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-blue-600 transition-colors font-medium">
          <ArrowLeft className="w-4 h-4" /> Voltar ao Início
        </Link>
      </div>

      {/* Title Card */}
      <div className="bg-white rounded-2xl border border-gray-100 p-6 md:p-8 mb-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-gray-800 flex items-center gap-2.5">
              <ShieldAlert className="text-blue-600 w-7 h-7" /> Painel do Supervisor Operacional
            </h1>
            <div className="flex items-center gap-3 mt-1 flex-wrap">
              <p className="text-sm text-gray-500">
                Supervisor de Serviço: <strong className="text-gray-800">{supervisorName}</strong> | Visão em tempo real do 4º e 6º BBM.
              </p>
              <button
                type="button"
                onClick={handleOpenReplaceSupervisor}
                className="px-2 py-1 bg-amber-100 hover:bg-amber-200 text-amber-700 rounded text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap uppercase tracking-wider"
                title="Assumir ou substituir o Supervisor de Operações do dia"
              >
                <RefreshCw className="w-3 h-3" /> Substituir
              </button>
            </div>
          </div>
          
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex flex-col max-w-full">
              <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1 ml-1">Data do Serviço / Histórico</span>
              <div className="flex flex-wrap items-center gap-2">
                {/* Date Picker Filter */}
                <div className="flex items-center gap-1.5 bg-gray-50 border border-gray-200/80 px-2.5 py-1.5 rounded-xl max-w-full">
                  <Clock className="w-4 h-4 text-blue-600 shrink-0" />
                  <span className="text-xs text-gray-500 font-medium whitespace-nowrap">Ciclo/Data:</span>
                  <input 
                    type="date" 
                    value={selectedDate} 
                    onChange={e => setSelectedDate(e.target.value)}
                    className="bg-transparent text-xs sm:text-sm font-bold text-gray-800 outline-none cursor-pointer min-w-0"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedDate(getCurrentCycleDate())}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-xl border transition-colors shrink-0 ${selectedDate === getCurrentCycleDate() ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}
                >
                  Serviço Atual
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const d = new Date();
                    d.setDate(d.getDate() - 1);
                    const dateStr = d.toISOString().split('T')[0];
                    setSelectedDate(dateStr);
                  }}
                  className="px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 transition-colors shrink-0"
                >
                  Serviço Anterior
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => loadData(true)}
              disabled={refreshing}
              className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer self-end mt-1 sm:mt-5"
              title="Atualizar dados dos quartéis"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-blue-600' : ''}`} />
              <span>{refreshing ? 'Atualizando...' : 'Atualizar'}</span>
            </button>
          </div>
        </div>

        {/* View Tabs & Action Buttons */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 pt-6 border-t border-gray-100">
          {/* Tabs */}
          <div className="flex bg-gray-100/80 p-1 rounded-xl">
            <button
              onClick={() => setActiveTab("geral")}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold transition-all ${
                activeTab === "geral"
                  ? "bg-white text-blue-600 shadow-sm"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              <Activity className="w-4 h-4" /> Visão Geral Consolidada
            </button>
            <button
              onClick={() => setActiveTab("obm")}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold transition-all ${
                activeTab === "obm"
                  ? "bg-white text-blue-600 shadow-sm"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              <Building2 className="w-4 h-4" /> Dados por OBM ({filteredOrgs.length})
            </button>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            <button 
              onClick={generateWhatsApp} 
              className="flex-1 sm:flex-none px-4 py-2.5 bg-[#25D366] text-white rounded-xl text-sm font-medium hover:bg-[#1ebd5a] flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
              title="Copiar resumo para envio no WhatsApp"
            >
              <Phone className="w-4 h-4" /> Relatório WhatsApp
            </button>
            <button 
              onClick={generateTextReport}
              className="flex-1 sm:flex-none px-4 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-medium hover:bg-blue-700 flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
              title="Copiar relatório formatado completo com ocorrências e observações"
            >
              <FileText className="w-4 h-4" /> Relatório Completo
            </button>
          </div>
        </div>
      </div>

      {/* Fiscal Substitutions Alert Banner */}
      {(() => {
        const substitutionAlerts: { orgName: string; oldFiscal: string; newFiscal: string; replacedAt: string }[] = [];
        reports.forEach(r => {
          if (r.fiscal_substitutions && Array.isArray(r.fiscal_substitutions) && r.fiscal_substitutions.length > 0) {
            const orgObj = orgList.find(o => o.id === r.organization_id);
            r.fiscal_substitutions.forEach((sub: any) => {
              substitutionAlerts.push({
                orgName: orgObj?.name || r.organization_name || 'OBM',
                oldFiscal: sub.old_fiscal,
                newFiscal: sub.new_fiscal,
                replacedAt: sub.replaced_at || 'recente'
              });
            });
          }
        });

        if (substitutionAlerts.length === 0) return null;

        return (
          <div className="mb-6 p-4 bg-amber-50 border-2 border-amber-300 rounded-2xl shadow-sm">
            <div className="flex items-center gap-2 text-amber-900 font-bold mb-2">
              <AlertTriangle className="w-5 h-5 text-amber-600 animate-bounce" />
              <span>⚠️ NOTIFICAÇÕES DE SUBSTITUIÇÃO DE FISCAL DE DIA</span>
            </div>
            <div className="space-y-1.5 text-xs text-amber-800">
              {substitutionAlerts.map((sub, idx) => (
                <div key={idx} className="flex items-center gap-2 bg-amber-100/70 px-3.5 py-2 rounded-xl border border-amber-200 font-medium">
                  <span className="font-bold text-amber-900">{sub.orgName}:</span>
                  <span>Fiscal de Dia <strong>{sub.oldFiscal}</strong> foi substituído por <strong>{sub.newFiscal}</strong> às {sub.replacedAt}.</span>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {loading ? (
        <div className="text-center p-12 bg-white rounded-2xl border border-gray-100 text-gray-500 font-medium">
          Carregando dados consolidados dos quarteis...
        </div>
      ) : errorMsg ? (
        <div className="text-center p-12 bg-white rounded-2xl border border-red-100 text-red-500 font-medium">
          Erro ao carregar dados: {errorMsg}
        </div>
      ) : (
        <>
          {/* ========================================================================= */}
          {/* TAB 1: VISÃO GERAL CONSOLIDADA (KPIs + RESUMO DE OCORRÊNCIAS/OBSERVAÇÕES) */}
          {/* ========================================================================= */}
          {activeTab === "geral" && (
            <div className="space-y-6">
              {/* PANORAMA GERAL - KPI CARDS */}
              <div>
                <h2 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-blue-500" /> Panorama Geral do Plantão Operacional
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* KPI 1: STATUS DAS OBMS */}
                  <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm hover:border-blue-200 transition-all">
                    <div className="flex justify-between items-start mb-2">
                      <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Relatório Operacional Quarteis</span>
                      <span className="p-2 bg-blue-50 rounded-xl text-blue-600">
                        <Building2 className="w-5 h-5" />
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-extrabold text-gray-800">{countEnviados}</span>
                      <span className="text-xs text-gray-400 font-medium">/ {totalOrgs} OBMs</span>
                    </div>
                    <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between text-xs">
                      <span className="text-green-600 font-semibold flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-green-500"></span> {countEnviados} Enviados
                      </span>
                      <span className="text-amber-600 font-semibold flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-amber-500"></span> {countAguardando + countPendentes} Pend.
                      </span>
                    </div>
                  </div>

                  {/* KPI 2: EFETIVO TOTAL */}
                  <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm hover:border-blue-200 transition-all">
                    <div className="flex justify-between items-start mb-2">
                      <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Efetivo Presente</span>
                      <span className="p-2 bg-emerald-50 rounded-xl text-emerald-600">
                        <Users className="w-5 h-5" />
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-extrabold text-gray-800">{totalEfetivoPresente}</span>
                      <span className="text-xs text-gray-400 font-medium">militares em serviço</span>
                    </div>
                    <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
                      <span>Previsto: <strong className="text-gray-700">{totalEfetivoPrevisto}</strong></span>
                      <span className="text-red-500 font-medium">Afastados: <strong>{totalEfetivoAfastado}</strong></span>
                    </div>
                  </div>

                  {/* KPI 3: VIATURAS */}
                  <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm hover:border-blue-200 transition-all">
                    <div className="flex justify-between items-start mb-2">
                      <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Frota Operacional</span>
                      <span className="p-2 bg-amber-50 rounded-xl text-amber-600">
                        <CarFront className="w-5 h-5" />
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-extrabold text-gray-800">{totalVtrOp}</span>
                      <span className="text-xs text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded">
                        {percentVtrOp}% Op
                      </span>
                    </div>
                    <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
                      <span>Total: <strong className="text-gray-700">{totalVtr}</strong> vtrs</span>
                      <span className="text-red-500 font-medium">Baixadas: <strong>{totalVtrBaix}</strong></span>
                    </div>
                  </div>

                  {/* KPI 4: OCORRÊNCIAS TOTAIS */}
                  <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm hover:border-blue-200 transition-all">
                    <div className="flex justify-between items-start mb-2">
                      <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Total Ocorrências</span>
                      <span className="p-2 bg-red-50 rounded-xl text-red-600">
                        <Flame className="w-5 h-5" />
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-extrabold text-gray-800">{totalOcorrencias}</span>
                      <span className="text-xs text-gray-400 font-medium">atendimentos</span>
                    </div>
                    <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
                      <span>Salv: <strong className="text-gray-700">{totalResgate}</strong></span>
                      <span>SOS: <strong className="text-gray-700">{totalSOS}</strong></span>
                      <span>DIRSO: <strong className="text-gray-700">{totalDirso}</strong></span>
                    </div>
                  </div>
                </div>
              </div>

              {/* SEGUNDA LINHA KPI - MATERIAIS & EQUIPAMENTOS */}
              <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Wrench className="w-5 h-5 text-blue-600" />
                    <h3 className="font-bold text-gray-800 text-sm">Prontidão dos Equipamentos e Materiais</h3>
                  </div>
                  <span className="text-xs text-gray-500">
                    Soma geral do inventário cadastrado pelos fiscais
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">Total de Itens</span>
                    <span className="text-xl font-bold text-gray-800">{totalEquip}</span>
                  </div>
                  <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-100/80">
                    <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block mb-1">Operacionais / Em VTR</span>
                    <span className="text-xl font-bold text-emerald-800">{totalEquipOp} ({percentEquipOp}%)</span>
                  </div>
                  <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-100/80">
                    <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wider block mb-1">Em Reserva Técnica</span>
                    <span className="text-xl font-bold text-blue-800">{totalEquipRes}</span>
                  </div>
                  <div className="p-3 bg-red-50/60 rounded-xl border border-red-100/80">
                    <span className="text-[10px] font-bold text-red-700 uppercase tracking-wider block mb-1">Baixados / Inoperantes</span>
                    <span className="text-xl font-bold text-red-800">{totalEquipBx}</span>
                  </div>
                </div>
              </div>

              {/* OBSERVAÇÕES E OCORRÊNCIAS DE MAIOR RELEVÂNCIA ORGANIZADAS POR QUARTEL */}
              <div className="bg-white rounded-2xl p-6 border border-gray-100 shadow-sm">
                <div className="flex items-center justify-between mb-6 border-b border-gray-100 pb-4">
                  <div>
                    <h3 className="font-bold text-gray-800 text-base flex items-center gap-2">
                      <FileText className="w-5 h-5 text-blue-600" />
                      Observações e Ocorrências de Relevância por OBM
                    </h3>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Informações registradas pelos Fiscais de Dia em cada unidade
                    </p>
                  </div>
                </div>

                <div className="space-y-4">
                  {orgList.map(org => {
                    const r = getReportForOrg(org.id);
                    const hasRelevantOccs = r?.occurrences?.relevant_occurrences && r.occurrences.relevant_occurrences.length > 0;
                    const hasDetailedReport = r?.occurrences?.detailed_report;
                    const hasGeneralObs = r?.general_observations;

                    if (!r) {
                      return (
                        <div key={org.id} className="p-4 rounded-xl border border-dashed border-gray-200 bg-gray-50/50 flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <span className="w-3 h-3 rounded-full bg-red-400"></span>
                            <div>
                              <h4 className="font-bold text-sm text-gray-700">{org.name} — {org.city}</h4>
                              <p className="text-xs text-gray-400">{org.battalion}</p>
                            </div>
                          </div>
                          <span className="text-xs text-red-500 font-medium bg-red-50 px-2.5 py-1 rounded border border-red-100">
                            Pendente (Sem Relatório Operacional)
                          </span>
                        </div>
                      );
                    }

                    return (
                      <div key={org.id} className="p-5 rounded-2xl border border-gray-200/80 bg-gray-50/30 hover:bg-gray-50/80 transition-all space-y-4">
                        {/* Header da OBM */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
                          <div className="flex items-center gap-3">
                            <span className={`w-3 h-3 rounded-full ${r.status === 'completed' || r.status === 'verified' ? 'bg-green-500' : 'bg-amber-500'}`}></span>
                            <div>
                              <h4 className="font-bold text-gray-800 text-sm">{org.name} ({org.city})</h4>
                              <p className="text-xs text-gray-500">
                                {org.battalion} • Fiscal: <strong className="text-gray-700">{r.fiscal_name || 'Não informado'}</strong>
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 text-xs">
                            <span className="px-2.5 py-1 bg-blue-50 text-blue-700 border border-blue-100 rounded-lg font-semibold">
                              VTRs: {r.vehicles?.filter((v:any)=>v.is_operational).length || 0} op / {r.vehicles?.filter((v:any)=>!v.is_operational).length || 0} bx
                            </span>
                            <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-100 rounded-lg font-semibold">
                              Efetivo Serv: {r.personnel && r.personnel.length > 0 ? (r.personnel[0].is_present !== undefined ? Math.max(0, r.personnel.filter((p:any)=>p.is_present).length - r.personnel.filter((p:any)=>p.is_absent).length) : Math.max(0, (r.personnel[0].sos || 0) + (r.personnel[0].salvamento || 0) + (r.personnel[0].dirso || 0) - (r.personnel[0].afastado || 0))) : 0}
                            </span>
                          </div>
                        </div>

                        {/* Ocorrências Relevantes se existirem */}
                        {hasRelevantOccs ? (
                          <div className="space-y-2">
                            <span className="text-xs font-bold text-red-600 uppercase tracking-wider flex items-center gap-1.5">
                              <ShieldAlert className="w-3.5 h-3.5 text-red-500" />
                              Ocorrências de Maior Relevância ({r.occurrences.relevant_occurrences.length}):
                            </span>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              {r.occurrences.relevant_occurrences.map((occ: any, idx: number) => (
                                <div key={idx} className="p-3 bg-white rounded-xl border border-red-100 shadow-2xs space-y-1">
                                  <div className="flex justify-between text-xs font-bold text-gray-800">
                                    <span>Nº {occ.number || 'S/N'} — {occ.nature || 'Ocorrência'}</span>
                                    <span className="text-red-600">{occ.departure_time || '--:--'}</span>
                                  </div>
                                  <p className="text-xs text-gray-600"><strong>Local:</strong> {occ.location || 'Não informado'}</p>
                                  {occ.observations && (
                                    <p className="text-xs text-gray-500 italic bg-gray-50 p-2 rounded border border-gray-100">
                                      "{occ.observations}"
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : null}

                        {/* Relatório Detalhado de Ocorrência se preenchido */}
                        {hasDetailedReport ? (
                          <div>
                            <span className="text-xs font-bold text-gray-500 uppercase tracking-wider block mb-1">
                              Relatório Detalhado de Atendimentos:
                            </span>
                            <div className="text-xs text-gray-700 bg-white p-3 rounded-xl border border-gray-200/80 whitespace-pre-wrap">
                              {hasDetailedReport}
                            </div>
                          </div>
                        ) : null}

                        {/* Observações Gerais do Plantão */}
                        {hasGeneralObs ? (
                          <div>
                            <span className="text-xs font-bold text-gray-500 uppercase tracking-wider block mb-1">
                              Observações Gerais do Fiscal:
                            </span>
                            <div className="text-xs text-gray-700 bg-white p-3 rounded-xl border border-gray-200/80 italic">
                              "{hasGeneralObs}"
                            </div>
                          </div>
                        ) : (!hasRelevantOccs && !hasDetailedReport ? (
                          <p className="text-xs text-gray-400 italic">Sem observações ou ocorrências graves registradas nesta OBM.</p>
                        ) : null)}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 2: DADOS INDIVIDUALIZADOS POR OBM (ROLAGEM CONTÍNUA / TELA INFINITA)  */}
          {/* ========================================================================= */}
          {activeTab === "obm" && (
            <div className="space-y-6">
              {/* Filter Controls */}
              <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm flex flex-col sm:flex-row gap-3">
                <select 
                  className="border-gray-200 rounded-xl text-sm sm:max-w-[220px] bg-gray-50 py-2.5 px-4 focus:ring-2 focus:ring-blue-100 outline-none transition-all font-medium"
                  value={filterBattalion}
                  onChange={e => setFilterBattalion(e.target.value)}
                >
                  <option value="Todos">Todos os Batalhões</option>
                  <option value="4º BBM">4º BBM</option>
                  <option value="6º BBM">6º BBM</option>
                </select>
                
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-3 w-4 h-4 text-gray-400" />
                  <input 
                     type="text" 
                     placeholder="Buscar por nome da OBM, cidade ou batalhão..." 
                     className="pl-10 w-full border-gray-200 rounded-xl text-sm bg-gray-50 py-2.5 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                     value={search}
                     onChange={e => setSearch(e.target.value)}
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      const allExp: Record<string, boolean> = {};
                      filteredOrgs.forEach(o => allExp[o.id] = true);
                      setExpandedOrgs(allExp);
                    }}
                    className="px-3 py-2 text-xs font-semibold text-blue-600 bg-blue-50 rounded-xl hover:bg-blue-100 transition-colors whitespace-nowrap"
                  >
                    Expandir Todas
                  </button>
                  <button
                    onClick={() => {
                      setExpandedOrgs({});
                    }}
                    className="px-3 py-2 text-xs font-semibold text-gray-600 bg-gray-100 rounded-xl hover:bg-gray-200 transition-colors whitespace-nowrap"
                  >
                    Recolher Todas
                  </button>
                </div>
              </div>

              {/* Continuous Vertical Cards Stream */}
              <div className="space-y-4">
                {filteredOrgs.map(org => {
                  const report = getReportForOrg(org.id);
                  const status = getTrafficLightStatusForOrg(org.id, report);
                  const isExpanded = !!expandedOrgs[org.id]; // Default false

                  const onlineFiscal = personnelList.find(
                    (p) => p.unidadeId === org.id && p.role === "fiscal" && onlineFiscals.includes(p.id)
                  );

                  return (
                    <div key={org.id} className="bg-white rounded-2xl border border-gray-200/80 shadow-sm overflow-hidden transition-all">
                      {/* OBM Header Bar */}
                      <div 
                        onClick={() => toggleOrgExpanded(org.id)}
                        className={`p-5 flex items-center justify-between cursor-pointer hover:bg-gray-50/80 transition-colors border-l-4 ${
                          status === 'green' ? 'border-l-emerald-500' : status === 'yellow' ? 'border-l-amber-500' : 'border-l-red-500'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <Building2 className="w-5 h-5 text-blue-600" />
                          <div>
                            <h3 className="text-base font-bold text-gray-800">{org.name}</h3>
                            <p className="text-xs text-gray-500">{org.city} | {org.battalion}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="text-xs text-gray-500 hidden sm:inline">
                            Fiscal: <strong className="text-gray-700">{report?.fiscal_name || onlineFiscal?.nomeGuerra || 'Não inf.'}</strong>
                          </span>

                          <span className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 ${
                            status === 'green' 
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' 
                              : status === 'yellow' 
                              ? 'bg-amber-50 text-amber-700 border border-amber-200' 
                              : 'bg-red-50 text-red-700 border border-red-200'
                          }`} title={status === 'yellow' && onlineFiscal ? `Fiscal Online: ${onlineFiscal.nomeGuerra} - ${onlineFiscal.whatsapp}` : undefined}>
                            <span className={`w-2 h-2 rounded-full ${status === 'green' ? 'bg-emerald-500' : status === 'yellow' ? 'bg-amber-500' : 'bg-red-500'}`}></span>
                            {status === 'green' ? 'Concluído' : status === 'yellow' ? 'Aguardando' : 'Sem Relatório Operacional'}
                          </span>

                          <button className="text-gray-400 p-1 hover:text-gray-600">
                            {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                          </button>
                        </div>
                      </div>

                      {/* Expanded OBM Full Details */}
                      {isExpanded && (
                        <div className="p-6 border-t border-gray-100 space-y-6 bg-slate-50/30">
                          {!report ? (
                            <div className="p-4 bg-red-50 border border-red-100 rounded-xl flex flex-col gap-2">
                              <div className="text-red-600 text-sm font-medium flex items-center gap-2">
                                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                                Nenhum Gestão Integrada de Prontidão e Emergências Operacionais (Relatório Operacional) enviado até o momento por esta OBM.
                              </div>
                              {status === 'yellow' && onlineFiscal && (
                                <div className="text-amber-700 text-xs font-medium bg-amber-50 p-2 rounded-lg border border-amber-100 flex items-center gap-2 mt-1">
                                  <Clock className="w-4 h-4" />
                                  Fiscal de Dia <strong>{onlineFiscal.nomeGuerra}</strong> conectou-se ao sistema e deve estar preenchendo o Relatório Operacional. Contato: {onlineFiscal.whatsapp}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                              {/* 1. EFETIVO */}
                              <div className="bg-white p-4 rounded-xl border border-gray-200/80 shadow-2xs space-y-3">
                                <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-2 border-b border-gray-100 pb-2">
                                  <Users className="w-4 h-4 text-blue-600" />
                                  Efetivo em Serviço
                                </h4>

                                <div className="space-y-2 text-xs">
                                  {report.personnel && report.personnel.length > 0 ? (
                                    report.personnel[0].is_present !== undefined ? (
                                      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                                        {report.personnel.map((p: any, idx: number) => (
                                          <div key={idx} className="flex justify-between items-center p-2 bg-gray-50 rounded-lg">
                                            <span className="font-semibold text-gray-700">{p.rank || ''} {p.full_name || p.nomeGuerra}</span>
                                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${p.is_present ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                                              {p.is_present ? 'Presente' : 'Afastado'}
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                    ) : (
                                      <div className="grid grid-cols-2 gap-2 text-center">
                                        <div className="p-2 bg-emerald-50 text-emerald-800 rounded-lg">
                                          <span className="block text-[10px] font-bold uppercase text-emerald-600">Serviço Real</span>
                                          <span className="text-lg font-extrabold">
                                            {Math.max(0, (report.personnel[0].sos || 0) + (report.personnel[0].salvamento || 0) + (report.personnel[0].dirso || 0) - (report.personnel[0].afastado || 0))}
                                          </span>
                                        </div>
                                        <div className="p-2 bg-red-50 text-red-800 rounded-lg">
                                          <span className="block text-[10px] font-bold uppercase text-red-600">Afastados</span>
                                          <span className="text-lg font-extrabold text-red-600">{report.personnel[0].afastado || 0}</span>
                                        </div>
                                      </div>
                                    )
                                  ) : (
                                    <span className="text-gray-400 italic">Nenhum efetivo listado</span>
                                  )}
                                </div>
                              </div>

                              {/* 2. VIATURAS */}
                              <div className="bg-white p-4 rounded-xl border border-gray-200/80 shadow-2xs space-y-3">
                                <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-2 border-b border-gray-100 pb-2">
                                  <CarFront className="w-4 h-4 text-amber-600" />
                                  Frota de Viaturas ({report.vehicles?.length || 0})
                                </h4>

                                <div className="space-y-2 max-h-48 overflow-y-auto pr-1 text-xs">
                                  {report.vehicles && report.vehicles.length > 0 ? (
                                    report.vehicles.map((v: any, idx: number) => (
                                      <div key={idx} className="p-2 bg-gray-50 rounded-lg flex justify-between items-center">
                                        <div>
                                          <span className="font-bold text-gray-800 block">{v.prefix || `VTR-${idx+1}`}</span>
                                          <span className="text-[10px] text-gray-500">{v.type || 'VTR Operacional'}</span>
                                        </div>
                                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${v.is_operational ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                                          {v.is_operational ? 'Operacional' : 'Baixada'}
                                        </span>
                                      </div>
                                    ))
                                  ) : (
                                    <span className="text-gray-400 italic">Nenhuma viatura cadastrada</span>
                                  )}
                                </div>
                              </div>

                              {/* 3. OCORRÊNCIAS */}
                              <div className="bg-white p-4 rounded-xl border border-gray-200/80 shadow-2xs space-y-3">
                                <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-2 border-b border-gray-100 pb-2">
                                  <Flame className="w-4 h-4 text-red-600" />
                                  Ocorrências Atendidas
                                </h4>

                                <div className="grid grid-cols-2 gap-2 text-xs">
                                  <div className="p-2 bg-gray-50 rounded-lg">
                                    <span className="text-gray-500 block text-[10px]">Salvamento:</span>
                                    <span className="font-bold text-gray-800 text-sm">{report.occurrences?.rescue_count || 0}</span>
                                  </div>
                                  <div className="p-2 bg-gray-50 rounded-lg">
                                    <span className="text-gray-500 block text-[10px]">SOS / Incêndio:</span>
                                    <span className="font-bold text-gray-800 text-sm">{report.occurrences?.sos_count || 0}</span>
                                  </div>
                                  <div className="p-2 bg-gray-50 rounded-lg">
                                    <span className="text-gray-500 block text-[10px]">DIRSO:</span>
                                    <span className="font-bold text-gray-800 text-sm">{report.occurrences?.dirso_count || 0}</span>
                                  </div>
                                  <div className="p-2 bg-gray-50 rounded-lg">
                                    <span className="text-gray-500 block text-[10px]">Florestal:</span>
                                    <span className="font-bold text-gray-800 text-sm">{report.occurrences?.wildfire_count || 0}</span>
                                  </div>
                                </div>

                                {report.general_observations && (
                                  <div className="pt-2 border-t border-gray-100">
                                    <span className="text-[10px] font-bold text-gray-400 uppercase block mb-1">Obs Fiscal:</span>
                                    <p className="text-[11px] text-gray-600 italic bg-gray-50 p-2 rounded">"{report.general_observations}"</p>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
