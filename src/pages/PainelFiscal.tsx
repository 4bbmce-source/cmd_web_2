import { useState, useEffect } from "react";
import { PERSONNEL, VEHICLES, MATERIALS_CATALOG } from "../lib/constants";
import { getCurrentCycleDate, getDailyReport, createDailyReport, updateDailyReport, getSyncStatus, syncPendingReports, registerOnDuty, unregisterOnDuty, getOnDutyPersonnel } from "../lib/api";
import { Activity, CarFront, Users, ClipboardList, Send, Phone, FileText, CheckCircle2, ShieldAlert, ArrowLeft, Plus, X, Edit, Clock, MapPin, Building2, Lock, Wifi, WifiOff, RefreshCw, CloudCheck, HardDrive, ChevronUp, ChevronDown, LogOut, Shield } from "lucide-react";

function NumberInputWithStepper({
  value,
  onChange,
  min = 0,
  max,
  className = "",
  inputClassName = "",
  disabled = false,
  placeholder = "0"
}: {
  value: number | string;
  onChange: (val: number) => void;
  min?: number;
  max?: number;
  className?: string;
  inputClassName?: string;
  disabled?: boolean;
  placeholder?: string;
}) {
  const [isFocused, setIsFocused] = useState(false);

  const numVal = typeof value === 'number' ? value : (parseInt(value as string) || 0);

  const handleIncrement = () => {
    let next = numVal + 1;
    if (max !== undefined && next > max) next = max;
    onChange(next);
  };

  const handleDecrement = () => {
    let next = numVal - 1;
    if (min !== undefined && next < min) next = min;
    onChange(next);
  };

  return (
    <div className={`relative inline-flex items-center ${className}`}>
      <input
        type="number"
        min={min}
        max={max}
        disabled={disabled}
        placeholder={placeholder}
        value={value}
        onFocus={() => setIsFocused(true)}
        onBlur={() => {
          setTimeout(() => setIsFocused(false), 200);
        }}
        onChange={(e) => {
          const val = parseInt(e.target.value);
          onChange(isNaN(val) ? 0 : val);
        }}
        className={`w-full text-center border border-gray-200 bg-white rounded-md py-1.5 focus:ring-2 focus:ring-blue-100 outline-none transition-all ${inputClassName} ${isFocused ? 'pr-6' : ''}`}
      />
      
      {isFocused && (
        <div className="absolute right-0.5 top-1/2 -translate-y-1/2 flex flex-col items-center justify-center bg-white border border-gray-200 rounded shadow-md text-gray-600 z-20 overflow-hidden">
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={(e) => {
              e.preventDefault();
              handleIncrement();
            }}
            className="p-1 hover:bg-blue-50 hover:text-blue-600 active:bg-blue-100 transition-colors cursor-pointer border-b border-gray-100"
            title="Aumentar (+1)"
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={(e) => {
              e.preventDefault();
              handleDecrement();
            }}
            className="p-1 hover:bg-blue-50 hover:text-blue-600 active:bg-blue-100 transition-colors cursor-pointer"
            title="Diminuir (-1)"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
import { jsPDF } from "jspdf";
import { Link } from "wouter";
import { useAuth } from "../context/AuthContext";
import "jspdf-autotable";

export default function PainelFiscal() {
  const { currentUser, orgList, personnelList, logout } = useAuth();
  const [selectedDate, setSelectedDate] = useState(() => getCurrentCycleDate());
  const date = selectedDate; // Alias for date calculations within page

  // Access is strictly restricted to military personnel with the 'fiscal' role
  const canAccess = currentUser.role === 'fiscal';

  // For non-admin fiscal, lock orgId to currentUser.unidadeId
  const initialOrgId = !currentUser.isAdmin ? currentUser.unidadeId : (orgList[0]?.id || 'org_1');
  const [orgId, setOrgId] = useState(initialOrgId);

  // Connectivity and Sync State
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [syncInfo, setSyncInfo] = useState(() => getSyncStatus());
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [copiedBtn, setCopiedBtn] = useState<'whatsapp' | 'completo' | 'enviar' | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(prev => (prev === msg ? null : prev));
    }, 4500);
  };

  const triggerButtonFeedback = (btn: 'whatsapp' | 'completo' | 'enviar') => {
    setCopiedBtn(btn);
    setTimeout(() => {
      setCopiedBtn(prev => (prev === btn ? null : prev));
    }, 3000);
  };

  // Register user as active fiscal
  useEffect(() => {
    if (canAccess) {
      const onlineFiscalsStr = localStorage.getItem("comandoweb_online_fiscals") || "[]";
      let onlineFiscals = JSON.parse(onlineFiscalsStr);
      if (!onlineFiscals.includes(currentUser.id)) {
        onlineFiscals.push(currentUser.id);
        localStorage.setItem("comandoweb_online_fiscals", JSON.stringify(onlineFiscals));
        window.dispatchEvent(new Event("storage"));
      }

      return () => {
        const currentStr = localStorage.getItem("comandoweb_online_fiscals") || "[]";
        let current = JSON.parse(currentStr);
        current = current.filter((id: string) => id !== currentUser.id);
        localStorage.setItem("comandoweb_online_fiscals", JSON.stringify(current));
        window.dispatchEvent(new Event("storage"));
      };
    }
  }, [canAccess, currentUser]);

  useEffect(() => {
    const handleStatusChange = () => {
      const online = navigator.onLine;
      setIsOnline(online);
      const currentSync = getSyncStatus();
      setSyncInfo(currentSync);
      if (online && currentSync.pendingCount > 0) {
        handleManualSync();
      }
    };

    window.addEventListener('online', handleStatusChange);
    window.addEventListener('offline', handleStatusChange);

    return () => {
      window.removeEventListener('online', handleStatusChange);
      window.removeEventListener('offline', handleStatusChange);
    };
  }, []);

  async function handleManualSync() {
    setIsSyncing(true);
    try {
      await syncPendingReports();
      setSyncInfo(getSyncStatus());
    } catch (e) {
      console.error("Erro na sincronização manual", e);
    } finally {
      setIsSyncing(false);
    }
  }

  // Keep orgId updated if user changes in header
  useEffect(() => {
    if (!currentUser.isAdmin) {
      setOrgId(currentUser.unidadeId);
    }
  }, [currentUser]);

  const org = orgList.find(o => o.id === orgId) || orgList[0] || { id: orgId, name: currentUser.unidadeNome || "OBM", city: "" };

  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  
  // Form States
  const [fiscalName, setFiscalName] = useState("");
  const [personnel, setPersonnel] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [equipment, setEquipment] = useState<any[]>([]);
  const [occurrences, setOccurrences] = useState<any>({
    rescue_count: 0, sos_count: 0, wildfire_count: 0, dirso_count: 0, detailed_report: "", observations: "", relevant_occurrences: []
  });
  const [generalObservations, setGeneralObservations] = useState("");
  const [showOccurrenceModal, setShowOccurrenceModal] = useState(false);
  const [editingOccIdx, setEditingOccIdx] = useState<number | null>(null);
  const [currentOcc, setCurrentOcc] = useState({
    number: "",
    nature: "",
    departure_time: "",
    arrival_time: "",
    return_time: "",
    location: "",
    observations: ""
  });

  // Custom Modals
  const [showReplaceModal, setShowReplaceModal] = useState(false);

  useEffect(() => {
    loadReport();
  }, [orgId, selectedDate]);

  async function loadReport() {
    setLoading(true);
    try {
      const isCurrentCycle = selectedDate === getCurrentCycleDate();
      let doc = await getDailyReport(orgId, selectedDate);
      
      const isFiscalUser = currentUser?.role === 'fiscal';

      if (!doc) {
        // Initialize new
        const initialPersonnel = [{
          id: 'efetivo_1',
          name: 'Bombeiros',
          total: PERSONNEL.filter(p => p.organization_id === orgId).length || 8,
          sos: 0,
          salvamento: 0,
          dirso: 0,
          afastado: 0
        }];
        const initialVehicles = VEHICLES.filter(v => v.organization_id === orgId).map(v => ({
          ...v, is_operational: true, is_lent: false, observations: ""
        }));
        const initialEquipment = MATERIALS_CATALOG.map(m => ({
          ...m, qty_total: 2, qty_on_vehicle: 1, qty_in_reserve: 1, qty_operational: 2, qty_lowered: 0, observations: ""
        }));
        
        const initialFiscal = isFiscalUser ? (currentUser.nomeGuerra || '') : '';

        doc = await createDailyReport({
          organization_id: orgId,
          organization_name: org.name,
          reference_date: selectedDate,
          status: 'pending',
          fiscal_name: initialFiscal,
          personnel: initialPersonnel,
          vehicles: initialVehicles,
          equipment: initialEquipment,
          occurrences: { rescue_count: 0, sos_count: 0, wildfire_count: 0, dirso_count: 0, dirso_wildfire_count: 0, detailed_report: "", observations: "", relevant_occurrences: [] },
          general_observations: ""
        });

        if (initialFiscal && currentUser && currentUser.id && isCurrentCycle) {
          await registerOnDuty(
            currentUser.id,
            initialFiscal,
            'fiscal',
            selectedDate,
            orgId
          );
        }
      } else {
        // Se já existe um relatório:
        const isFiscalVacant = !doc.fiscal_name || doc.fiscal_name === "Aguardando novo operador";
        
        if (isFiscalVacant) {
          // Se o cargo de fiscal está vago e o usuário atual é do tipo Fiscal abrindo no ciclo atual:
          if (currentUser && currentUser.nomeGuerra && isFiscalUser && isCurrentCycle) {
            let updatedSubs = doc.fiscal_substitutions || [];
            if (updatedSubs.length > 0) {
              const lastSub = updatedSubs[updatedSubs.length - 1];
              if (lastSub.new_fiscal === "Aguardando novo operador" || lastSub.newFiscal === "Aguardando novo operador") {
                if (lastSub.new_fiscal) lastSub.new_fiscal = currentUser.nomeGuerra;
                if (lastSub.newFiscal) lastSub.newFiscal = currentUser.nomeGuerra;
              }
            }
            doc.fiscal_name = currentUser.nomeGuerra;
            doc.fiscal_substitutions = updatedSubs;
            await updateDailyReport(doc.id, { fiscal_name: currentUser.nomeGuerra, fiscal_substitutions: updatedSubs });
            
            if (currentUser.id) {
              await registerOnDuty(
                currentUser.id,
                currentUser.nomeGuerra,
                'fiscal',
                selectedDate,
                orgId
              );
            }
          }
        } else {
          // Já existe um fiscal atribuído e não está vago.
          if (isCurrentCycle && doc.fiscal_name) {
            if (currentUser && currentUser.nomeGuerra === doc.fiscal_name && currentUser.id) {
              await registerOnDuty(
                currentUser.id,
                doc.fiscal_name,
                'fiscal',
                selectedDate,
                orgId
              );
            }
          }
        }
      }

      // 8h shift logic: if report is pending and fiscal accesses after 8h (or current cycle), turn status to in_progress (yellow)
      if (doc && doc.status === 'pending' && isCurrentCycle) {
        doc.status = 'in_progress';
        await updateDailyReport(doc.id, { status: 'in_progress' });
      }

      setReport(doc);
      setFiscalName(doc.fiscal_name || "");
      let personnelData = doc.personnel || [];
      if (personnelData.length > 0 && personnelData[0].is_present !== undefined) {
         personnelData = [{
           id: 'efetivo_1',
           name: 'Bombeiros',
           total: personnelData.length,
           sos: personnelData.filter((p:any) => p.is_present).length,
           salvamento: 0,
           dirso: 0,
           afastado: personnelData.filter((p:any) => p.is_absent).length
         }];
      } else if (personnelData.length === 0) {
         personnelData = [{
           id: 'efetivo_1',
           name: 'Bombeiros',
           total: PERSONNEL.filter(p => p.organization_id === orgId).length || 8,
           sos: 0,
           salvamento: 0,
           dirso: 0,
           afastado: 0
         }];
      }
      setPersonnel(personnelData);
      setVehicles(doc.vehicles || []);
      
      let eqData = doc.equipment || [];
      const missingEq = MATERIALS_CATALOG.filter(m => !eqData.some((e: any) => e.id === m.id)).map(m => ({
        ...m, qty_total: 2, qty_on_vehicle: 1, qty_in_reserve: 1, qty_operational: 2, qty_lowered: 0, observations: ""
      }));
      setEquipment([...eqData, ...missingEq]);

      setOccurrences(doc.occurrences || { rescue_count: 0, sos_count: 0, wildfire_count: 0, dirso_count: 0, dirso_wildfire_count: 0, detailed_report: "", observations: "", relevant_occurrences: [] });
      setGeneralObservations(doc.general_observations || "");
      setErrorMsg("");
      setSyncInfo(getSyncStatus());
    } catch (e: any) {
      console.error(e);
      setErrorMsg(e.message || String(e));
    }
    setLoading(false);
  }

  function handleOpenReplaceFiscal() {
    setShowReplaceModal(true);
  }

  async function confirmReplaceFiscal() {
    let currentReport = report;
    if (!currentReport) {
      currentReport = await getDailyReport(orgId, selectedDate);
    }

    const oldFiscal = fiscalName || currentReport?.fiscal_name || currentUser.nomeGuerra || 'Anterior';

    const existingSubstitutions = currentReport?.fiscal_substitutions || [];
    const newSubstitutions = [
      ...existingSubstitutions,
      {
        old_fiscal: oldFiscal,
        new_fiscal: "Aguardando novo operador",
        oldFiscal: oldFiscal,
        newFiscal: "Aguardando novo operador",
        replaced_at: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
        replacedAt: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
        date: selectedDate
      }
    ];

    const payload = {
      ...(currentReport || {}),
      organization_id: orgId,
      reference_date: selectedDate,
      status: 'pending',
      fiscal_name: "", // deixa vago para o próximo operador que fizer login assumir
      fiscal_substitutions: newSubstitutions
    };

    let updatedDoc;
    if (currentReport?.id) {
      updatedDoc = await updateDailyReport(currentReport.id, payload);
    } else {
      updatedDoc = await createDailyReport({
        ...payload,
        organization_name: org.name,
        personnel,
        vehicles,
        equipment,
        occurrences,
        general_observations: generalObservations
      });
    }

    await unregisterOnDuty('fiscal', selectedDate, orgId);

    setFiscalName("");
    setReport({ ...(currentReport || {}), ...updatedDoc, status: 'pending', fiscal_name: "", fiscal_substitutions: newSubstitutions });
    setShowReplaceModal(false);
    logout();
  }

  async function saveReport(targetStatus = 'in_progress') {
    if (!report) return;
    const totalOccurrences = Number(occurrences.rescue_count) + Number(occurrences.sos_count) + Number(occurrences.dirso_count);
    
    const payload = {
      ...report,
      organization_id: orgId,
      reference_date: selectedDate,
      status: targetStatus,
      fiscal_name: fiscalName || currentUser.nomeGuerra || '',
      personnel,
      vehicles,
      equipment,
      occurrences: { ...occurrences, total_count: totalOccurrences },
      general_observations: generalObservations,
      fiscal_substitutions: report.fiscal_substitutions || []
    };
    
    const res = await updateDailyReport(report.id, payload);
    setReport({ ...report, ...res, status: targetStatus, fiscal_name: payload.fiscal_name });
    setSyncInfo(getSyncStatus());
    setLastSaved(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));

    if (targetStatus === 'completed') {
      triggerButtonFeedback('enviar');
      showToast("✅ Os dados foram enviados para o Supervisor Operacional!");
    }
  }

  const generateWhatsApp = () => {
    const cleanWarName = (name: string | undefined | null) => {
      if (!name) return "";
      return name
        .replace(/\s*\([^)]*\)/gi, "")
        .replace(/\s*-\s*(Adm|Admin|Fiscal|Supervisor)/gi, "")
        .trim();
    };

    // Date formatting
    const dateParts = date.split('-');
    const year = Number(dateParts[0]);
    const month = Number(dateParts[1]) - 1;
    const day = Number(dateParts[2]);
    const d = new Date(year, month, day);
    const daysOfWeek = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
    const dayOfWeekStr = daysOfWeek[d.getDay()] || 'Sexta-feira';
    const formattedDateStr = `${dateParts[2]}/${dateParts[1]}/${dateParts[0]}`;

    const shortCity = org.city || org.name.split('/')[0];
    const rawFiscal = fiscalName || currentUser.nomeGuerra;
    const cleanFiscal = cleanWarName(rawFiscal) || 'Não registrado';

    // Find fiscal contact phone
    const fiscalPerson = personnelList?.find((p: any) => p.unidadeId === org.id || cleanWarName(p.nomeGuerra) === cleanFiscal);
    const fiscalPhone = fiscalPerson?.whatsapp || currentUser.whatsapp || '(88) 99900-0000';

    // 1. Viaturas
    const opVtrs: string[] = [];
    const baixVtrs: string[] = [];
    vehicles.forEach(v => {
      const prefix = v.prefix || v.name || 'VTR';
      if (v.is_operational) {
        opVtrs.push(prefix);
      } else {
        baixVtrs.push(`${prefix} baixada`);
      }
    });
    const allVehiclesStr = [...opVtrs, ...baixVtrs].join(', ') || 'Nenhuma VTR cadastrada';

    // 2. Personnel
    let pres = 0;
    if (personnel && personnel.length > 0) {
      if (personnel[0].is_present !== undefined) {
        pres = Math.max(0, personnel.filter((p: any) => p.is_present).length - personnel.filter((p: any) => p.is_absent).length);
      } else {
        const p0 = personnel[0];
        pres = Math.max(0, (p0?.sos || 0) + (p0?.salvamento || 0) + (p0?.dirso || 0) - (p0?.afastado || 0));
      }
    }

    // 3. Equipment
    let hasDesen = false;
    let epraQty = 0;
    let cilindrosQty = 0;
    let motosopradorQty = 0;
    let motosserraQty = 0;
    let bombaCostalQty = 0;

    equipment.forEach(e => {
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

    let text = `🚨 *RESUMO OPERACIONAL — ${org.name.toUpperCase()}*\n`;
    text += `📅 *Serviço:* ${formattedDateStr} (${dayOfWeekStr})\n\n`;

    text += `👮 *Fiscal de Serviço:* ${cleanFiscal} 📞 ${fiscalPhone}\n\n`;

    text += `✅ *Levantamento operacional concluído para ${shortCity}.*\n\n`;

    text += `🚒 *Viaturas operacionais:* ${opVtrs.length}\n`;
    text += `👨‍🚒 *Efetivo de serviço:* ${pres} militares\n\n`;

    text += `🛠 *Desencarcerador:* ${hasDesen ? 'Possui equipamento' : 'Não possui equipamento'}\n\n`;

    text += `⚙️ *Equipamentos Operacionais:*\n\n`;

    text += `🫁 *Distribuição EPRA:*\n`;
    text += `• ${shortCity}: EPRA ${String(epraQty).padStart(2, '0')}; Cilindros Extras ${String(cilindrosQty).padStart(2, '0')}\n\n`;

    text += `🌲 *Distribuição Florestal:*\n`;
    text += `• ${shortCity}: Motosoprador ${String(motosopradorQty).padStart(2, '0')}; Motosserra ${String(motosserraQty).padStart(2, '0')}; Bomba Costal ${String(bombaCostalQty).padStart(2, '0')}\n\n`;

    text += `🚒 *Viaturas:*\n`;
    text += `• ${shortCity}: ${allVehiclesStr}\n\n`;

    if (generalObservations && generalObservations.trim().length > 0) {
      text += `📌 *Observação:* ${generalObservations.trim()}\n\n`;
    } else {
      text += `📌 *Observação:* Operando sem alterações.\n\n`;
    }

    text += `⚠️ *Orientação Operacional:* Em caso de ocorrência de maior porte, com necessidade de apoio ou coordenação, informar imediatamente ao Supervisor de Operações do 4º e 6º BBM.`;

    navigator.clipboard.writeText(text);
    triggerButtonFeedback('whatsapp');
    showToast("📋 O relatório para WhatsApp foi copiado para a área de transferência!");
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
  // FORMATTED TEXT REPORT GENERATOR FOR FISCAL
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

    const shortCity = org.city || org.name.split('/')[0];
    const rawFiscal = fiscalName || currentUser.nomeGuerra;
    const cleanFiscal = cleanWarName(rawFiscal) || 'Não registrado';

    const fiscalPerson = personnelList?.find((p: any) => p.unidadeId === org.id || cleanWarName(p.nomeGuerra) === cleanFiscal);
    const fiscalPhone = fiscalPerson?.whatsapp || currentUser.whatsapp || '(88) 99900-0000';

    const opVtrs: string[] = [];
    const baixVtrs: string[] = [];
    vehicles.forEach(v => {
      const prefix = v.prefix || v.name || 'VTR';
      if (v.is_operational) opVtrs.push(prefix);
      else baixVtrs.push(`${prefix} (BAIXADA)`);
    });
    const allVtrsStr = [...opVtrs, ...baixVtrs].join(', ') || 'Nenhuma VTR cadastrada';

    let pres = 0;
    if (personnel && personnel.length > 0) {
      if (personnel[0].is_present !== undefined) {
        pres = Math.max(0, personnel.filter((p: any) => p.is_present).length - personnel.filter((p: any) => p.is_absent).length);
      } else {
        const p0 = personnel[0];
        pres = Math.max(0, (p0?.sos || 0) + (p0?.salvamento || 0) + (p0?.dirso || 0) - (p0?.afastado || 0));
      }
    }

    let hasDesen = false;
    let epraQty = 0;
    let cilindrosQty = 0;
    let motosopradorQty = 0;
    let motosserraQty = 0;
    let bombaCostalQty = 0;

    equipment.forEach(e => {
      const nameLower = (e.name || '').toLowerCase();
      const opQty = Number(e.qty_operational !== undefined ? e.qty_operational : (e.qty_total || 0));

      if (nameLower.includes('desencarcerador')) {
        if (opQty > 0 || Number(e.qty_total || 0) > 0) hasDesen = true;
      }
      if (nameLower.includes('epra') && !nameLower.includes('cilindro')) epraQty += opQty;
      if (nameLower.includes('cilindro')) cilindrosQty += opQty;
      if (nameLower.includes('motosoprador') || nameLower.includes('soprador')) motosopradorQty += opQty;
      if (nameLower.includes('motosserra') || nameLower.includes('serra')) motosserraQty += opQty;
      if (nameLower.includes('bomba') || nameLower.includes('costal')) bombaCostalQty += opQty;
    });

    const salv = Number(occurrences.rescue_count) || 0;
    const sos = Number(occurrences.sos_count) || 0;
    const dirso = Number(occurrences.dirso_count) || 0;
    const totalOcc = salv + sos + dirso;
    const totalWildfires = (Number(occurrences.wildfire_count) || 0) + (Number(occurrences.dirso_wildfire_count) || 0);

    let r = `================================================================================\n`;
    r += `           CORPO DE BOMBEIROS MILITAR DO CEARÁ — CBMCE\n`;
    r += `                 ${org.name.toUpperCase()} — ${org.city.toUpperCase()}\n`;
    r += `            RELATÓRIO DO MAPA DIÁRIO DE SERVIÇO (Relatório Operacional)\n`;
    r += `================================================================================\n\n`;

    r += `📋 RELATÓRIO OPERACIONAL DA UNIDADE\n`;
    r += `Data do Serviço: ${formattedDateStr} (${dayOfWeekStr})\n`;
    r += `Fiscal de Serviço: ${cleanFiscal} 📞 ${fiscalPhone}\n`;
    r += `Status do Relatório Operacional: ${report?.status === 'completed' || report?.status === 'verified' ? 'Concluído/Enviado' : 'Em Preenchimento'}\n\n`;

    r += `--------------------------------------------------------------------------------\n`;
    r += `1. EFETIVO MILITAR E FROTA DE VIATURAS\n`;
    r += `--------------------------------------------------------------------------------\n`;
    r += `• Efetivo de Serviço: ${pres} militares presentes\n`;
    r += `• Viaturas Operacionais: ${opVtrs.length} (${opVtrs.join(', ') || 'Nenhuma'})\n`;
    r += `• Viaturas Baixadas: ${baixVtrs.length} (${baixVtrs.join(', ') || 'Nenhuma'})\n`;
    r += `• Relação Completa de Frota: ${allVtrsStr}\n\n`;

    r += `--------------------------------------------------------------------------------\n`;
    r += `2. INVENTÁRIO DE EQUIPAMENTOS OPERACIONAIS\n`;
    r += `--------------------------------------------------------------------------------\n`;
    r += `• Desencarcerador: ${hasDesen ? 'Possui equipamento operacional' : 'Não possui equipamento'}\n`;
    r += `• Equipamentos EPRA: EPRA ${String(epraQty).padStart(2, '0')}; Cilindros Extras ${String(cilindrosQty).padStart(2, '0')}\n`;
    r += `• Equipamentos Florestais: Motosoprador ${String(motosopradorQty).padStart(2, '0')}; Motosserra ${String(motosserraQty).padStart(2, '0')}; Bomba Costal ${String(bombaCostalQty).padStart(2, '0')}\n\n`;

    r += `--------------------------------------------------------------------------------\n`;
    r += `3. ESTATÍSTICA DE OCORRÊNCIAS DA OBM\n`;
    r += `--------------------------------------------------------------------------------\n`;
    r += `• Salvamento / Resgate: ${salv} atendimento(s)\n`;
    r += `• SOS / Combate a Incêndio: ${sos} atendimento(s)\n`;
    r += `• Equipes DIRSO: ${dirso} atendimento(s)\n`;
    r += `• TOTAL GERAL DE OCORRÊNCIAS: ${totalOcc} atendimento(s)\n`;
    if (totalWildfires > 0) {
      r += `• (Incêndios Florestais registrados nas ocorrências: ${totalWildfires})\n`;
    }
    r += `\n`;

    r += `--------------------------------------------------------------------------------\n`;
    r += `4. OCORRÊNCIAS DE MAIOR RELEVÂNCIA (DETALHAMENTO)\n`;
    r += `--------------------------------------------------------------------------------\n`;
    if (occurrences.relevant_occurrences && occurrences.relevant_occurrences.length > 0) {
      occurrences.relevant_occurrences.forEach((occ: any) => {
        r += `[Ocorrência Nº ${occ.number || 'S/N'}]\n`;
        r += `  • Natureza: ${correctTextSpelling(occ.nature) || 'Não informada'}\n`;
        r += `  • Horários: Saída ${occ.departure_time || '--:--'} | Chegada Local ${occ.arrival_time || '--:--'} | Retorno ${occ.return_time || '--:--'}\n`;
        r += `  • Local: ${correctTextSpelling(occ.location) || 'Não informado'}\n`;
        if (occ.observations) {
          r += `  • Histórico/Descrição: ${correctTextSpelling(occ.observations)}\n`;
        }
        r += `\n`;
      });
    } else {
      r += `Nenhuma ocorrência de vulto/maior relevância registrada no plantão.\n\n`;
    }

    r += `--------------------------------------------------------------------------------\n`;
    r += `5. OBSERVAÇÕES E REGISTROS DO PLANTÃO\n`;
    r += `--------------------------------------------------------------------------------\n`;
    if (generalObservations && generalObservations.trim().length > 0) {
      r += `• ${correctTextSpelling(generalObservations)}\n\n`;
    } else {
      r += `Operando sem alterações técnicas ou administrativas registradas.\n\n`;
    }

    r += `--------------------------------------------------------------------------------\n`;
    r += `⚠️ Orientação Operacional: Em caso de ocorrência de maior porte, com necessidade de apoio ou coordenação, informar imediatamente ao Supervisor de Operações do 4º e 6º BBM.\n`;
    r += `================================================================================\n`;

    navigator.clipboard.writeText(r);
    triggerButtonFeedback('completo');
    showToast("📋 O relatório completo foi copiado para a área de transferência!");
  };

  const [activeTab, setActiveTab] = useState("efetivo");

  if (!canAccess) {
    return (
      <div className="max-w-md mx-auto p-6 my-12 bg-white rounded-2xl border border-red-100 shadow-sm text-center">
        <ShieldAlert className="w-12 h-12 text-red-500 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-gray-800">Acesso Restrito ao Painel do Fiscal</h2>
        <p className="text-sm text-gray-600 mt-2 mb-6">
          O seu perfil de acesso atual (<strong>{currentUser.role === 'supervisor' ? 'Supervisor Operacional' : 'Usuário Sem Acesso'}</strong>) não possui permissão para preencher o Relatório Operacional.
        </p>
        <Link href="/" className="inline-flex items-center justify-center px-5 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-medium hover:bg-blue-700 transition-colors">
          Voltar ao Início
        </Link>
      </div>
    );
  }

  if (loading) return <div className="p-8 text-center text-gray-500">Carregando dados da OBM...</div>;
  if (errorMsg) return <div className="p-8 text-center text-red-500">Erro: {errorMsg}</div>;

  const isGreen = report?.status === 'completed' || report?.status === 'verified';
  const isYellow = report?.status === 'in_progress';

  return (
    <div className="max-w-4xl mx-auto p-4 pb-24">
      {/* Replace Fiscal Modal */}
      {showReplaceModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl p-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center shrink-0">
                <RefreshCw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-gray-800">Passar Serviço / Deixar Função</h3>
                <p className="text-xs text-gray-500">Confirmar saída da função de Fiscal de Dia da OBM</p>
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
                Unidade: <strong>{org.name}</strong> | Data: <strong>{selectedDate}</strong>
              </p>
              <p className="text-[11px] text-gray-600 pt-1">
                Ao confirmar, você <strong>deixará de ser o Fiscal de Dia</strong> desta OBM para o ciclo do dia <strong>{selectedDate}</strong>.
              </p>
              <p className="text-[11px] text-amber-800 bg-amber-50 p-2 rounded border border-amber-200 mt-2">
                ⚠️ A substituição será registrada no relatório. O sistema passará o serviço e encerrará sua sessão para que o novo Fiscal de Dia possa logar e assumir a função.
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
                onClick={confirmReplaceFiscal}
                className="px-5 py-2.5 text-xs font-semibold bg-amber-500 text-white hover:bg-amber-600 rounded-xl transition-colors flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <CheckCircle2 className="w-4 h-4" /> Confirmar e Passar Serviço
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/" className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-blue-600 transition-colors font-medium">
            <ArrowLeft className="w-4 h-4" /> Voltar
          </Link>
        </div>

        {/* Persistence & Connection Indicator */}
        <div className="flex items-center gap-2 text-xs">
          {!isOnline ? (
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 text-amber-800 border border-amber-200 rounded-full font-medium">
              <WifiOff className="w-3.5 h-3.5 text-amber-600 animate-pulse" />
              <span>Modo Offline (Salvo no Dispositivo)</span>
            </div>
          ) : syncInfo.pendingCount > 0 ? (
            <button 
              onClick={handleManualSync}
              disabled={isSyncing}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-full font-medium transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-blue-600 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Sincronizando...' : `${syncInfo.pendingCount} pendente(s) - Sincronizar`}</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200/80 rounded-full font-medium">
              <CloudCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Sincronizado na Nuvem</span>
              {lastSaved && <span className="text-gray-400 font-normal">({lastSaved})</span>}
            </div>
          )}
        </div>
      </div>

      {/* Floating Toast Notification Overlay */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 max-w-sm sm:max-w-md bg-emerald-900 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 border border-emerald-700 animate-in fade-in slide-in-from-top-4 duration-200">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <p className="text-xs sm:text-sm font-semibold leading-snug">{toastMessage}</p>
          <button
            onClick={() => setToastMessage(null)}
            className="text-emerald-300 hover:text-white p-1 rounded-lg hover:bg-emerald-800 transition-colors ml-auto cursor-pointer"
            title="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="bg-white rounded-2xl border border-gray-100 p-6 md:p-10 mb-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-semibold tracking-tight text-gray-800">Relatório Operacional - Fiscal de Dia</h1>
              <div className="flex items-center gap-1.5 bg-gray-50 px-2 py-1 rounded-full border border-gray-100">
                <div className={`w-3 h-3 rounded-full shadow-sm ${isGreen ? 'bg-green-500' : isYellow ? 'bg-yellow-500' : 'bg-red-500'}`}></div>
                <span className={`text-[10px] font-bold uppercase tracking-wider ${isGreen ? 'text-green-600' : isYellow ? 'text-yellow-600' : 'text-red-600'}`}>
                  {isGreen ? 'Enviado' : isYellow ? 'Aguardando / Em preenchimento' : 'Pendente (Redefinido)'}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-3 mt-1 flex-wrap">
              <p className="text-sm text-gray-500">
                {org.name} — {org.city} | Fiscal: <strong className="text-gray-800">{fiscalName || 'Não informado'}</strong>
              </p>
              <button
                type="button"
                onClick={handleOpenReplaceFiscal}
                className="px-2 py-1 bg-amber-100 hover:bg-amber-200 text-amber-700 rounded text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap uppercase tracking-wider"
                title="Substituir o Fiscal de Dia da OBM (Altera semáforo para Vermelho e registra a substituição)"
              >
                <RefreshCw className="w-3 h-3" /> Substituir
              </button>
            </div>
          </div>
          
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-col">
              <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1 ml-1">Data do Serviço / Histórico</span>
              <div className="flex flex-wrap items-center gap-2">
                {/* Date Selector */}
                <div className="flex items-center gap-2 bg-gray-50 border border-gray-200 px-3 py-1.5 rounded-xl">
                  <Clock className="w-4 h-4 text-blue-600 shrink-0" />
                  <span className="text-xs text-gray-500 font-medium whitespace-nowrap">Data:</span>
                  <input 
                    type="date" 
                    value={selectedDate} 
                    onChange={e => setSelectedDate(e.target.value)}
                    className="bg-transparent text-sm font-bold text-gray-800 outline-none cursor-pointer min-w-0"
                  />
                </div>
                
                <button
                  type="button"
                  onClick={() => setSelectedDate(getCurrentCycleDate())}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors shrink-0 ${selectedDate === getCurrentCycleDate() ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}
                >
                  Serviço Atual (Hoje)
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const d = new Date();
                    d.setDate(d.getDate() - 1);
                    const dateStr = d.toISOString().split('T')[0];
                    setSelectedDate(dateStr);
                  }}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 transition-colors shrink-0"
                >
                  Serviço Anterior
                </button>
              </div>
            </div>

            {/* OBM Selection / Lock */}
            {currentUser.isAdmin ? (
              <select 
                value={orgId} 
                onChange={e => setOrgId(e.target.value)}
                className="border-gray-200 rounded-lg text-sm bg-gray-50 py-2.5 pl-4 pr-10 focus:ring-2 focus:ring-blue-100 transition-all outline-none"
              >
                {orgList.map(o => <option key={o.id} value={o.id}>{o.name} - {o.city}</option>)}
              </select>
            ) : (
              <div className="flex items-center gap-2 bg-blue-50/80 border border-blue-200/60 px-4 py-2 rounded-xl text-blue-900 text-sm font-semibold">
                <Building2 className="w-4 h-4 text-blue-600" />
                <span>OBM: <strong>{org.name}</strong></span>
                <span className="text-[10px] bg-blue-200/80 text-blue-800 px-2 py-0.5 rounded font-bold uppercase ml-1 flex items-center gap-1">
                  <Lock className="w-3 h-3" /> Fixa
                </span>
              </div>
            )}
          </div>
        </div>

      </div>

      {/* Tabs */}
      <div className="flex overflow-x-auto mb-6 bg-white rounded-xl border border-gray-100 p-1.5">
        {[
          { id: 'efetivo', label: 'Efetivo' },
          { id: 'viaturas', label: 'Viaturas' },
          { id: 'equipamentos', label: 'Equipamentos' },
          { id: 'ocorrencias', label: 'Ocorrências' },
          { id: 'obs', label: 'Observações' }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex-1 whitespace-nowrap px-4 py-2.5 text-sm font-medium rounded-lg transition-colors ${activeTab === tab.id ? 'bg-blue-50 text-blue-600' : 'text-gray-500 hover:bg-gray-50'}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="bg-white rounded-2xl border border-gray-100 p-6 md:p-10 mb-6">
        {activeTab === 'efetivo' && (
          <div>
            <h2 className="text-sm font-bold text-gray-400 uppercase tracking-widest mb-6 flex items-center gap-2"><Users className="w-5 h-5 text-blue-400"/> EFETIVO DO DIA</h2>
            <div className="overflow-x-auto bg-gray-50 rounded-2xl p-4 border border-gray-100">
              <table className="w-full text-left">
                <thead>
                  <tr className="text-[10px] text-gray-400 uppercase tracking-wider">
                    <th className="px-4 py-3">Categoria</th>
                    {personnel.map((p, idx) => (
                      <th key={idx} className="px-4 py-3 text-center">{p.name || 'Bombeiros'}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="text-sm text-gray-600">
                  <tr className="border-t border-gray-100 hover:bg-white transition-colors">
                    <td className="px-4 py-4 font-medium text-gray-700">Total (Efetivo Real)</td>
                    {personnel.map((p, idx) => (
                      <td key={idx} className="px-4 py-4 text-center font-bold text-blue-700">
                        {Math.max(0, (p.sos || 0) + (p.salvamento || 0) + (p.dirso || 0) - (p.afastado || 0))}
                      </td>
                    ))}
                  </tr>
                  <tr className="border-t border-gray-100 hover:bg-white transition-colors bg-blue-50/30">
                    <td className="px-4 py-4 font-medium text-gray-700">SOS</td>
                    {personnel.map((p, idx) => (
                      <td key={idx} className="p-2">
                        <NumberInputWithStepper
                          min={0}
                          value={p.sos}
                          className="w-full max-w-[120px] mx-auto block"
                          onChange={val => {
                            const newP = [...personnel];
                            newP[idx].sos = val;
                            newP[idx].total = Math.max(0, (newP[idx].sos || 0) + (newP[idx].salvamento || 0) + (newP[idx].dirso || 0) - (newP[idx].afastado || 0));
                            setPersonnel(newP);
                          }}
                        />
                      </td>
                    ))}
                  </tr>
                  <tr className="border-t border-gray-100 hover:bg-white transition-colors bg-blue-50/30">
                    <td className="px-4 py-4 font-medium text-gray-700">Salvamento</td>
                    {personnel.map((p, idx) => (
                      <td key={idx} className="p-2">
                        <NumberInputWithStepper
                          min={0}
                          value={p.salvamento}
                          className="w-full max-w-[120px] mx-auto block"
                          onChange={val => {
                            const newP = [...personnel];
                            newP[idx].salvamento = val;
                            newP[idx].total = Math.max(0, (newP[idx].sos || 0) + (newP[idx].salvamento || 0) + (newP[idx].dirso || 0) - (newP[idx].afastado || 0));
                            setPersonnel(newP);
                          }}
                        />
                      </td>
                    ))}
                  </tr>
                  <tr className="border-t border-gray-100 hover:bg-white transition-colors bg-blue-50/30">
                    <td className="px-4 py-4 font-medium text-gray-700">DIRSO</td>
                    {personnel.map((p, idx) => (
                      <td key={idx} className="p-2">
                        <NumberInputWithStepper
                          min={0}
                          value={p.dirso}
                          className="w-full max-w-[120px] mx-auto block"
                          onChange={val => {
                            const newP = [...personnel];
                            newP[idx].dirso = val;
                            newP[idx].total = Math.max(0, (newP[idx].sos || 0) + (newP[idx].salvamento || 0) + (newP[idx].dirso || 0) - (newP[idx].afastado || 0));
                            setPersonnel(newP);
                          }}
                        />
                      </td>
                    ))}
                  </tr>
                  <tr className="border-t border-gray-100 hover:bg-white transition-colors bg-red-50/30">
                    <td className="px-4 py-4 font-medium text-gray-700">Afastados</td>
                    {personnel.map((p, idx) => (
                      <td key={idx} className="p-2">
                        <NumberInputWithStepper
                          min={0}
                          value={p.afastado}
                          className="w-full max-w-[120px] mx-auto block"
                          onChange={val => {
                            const newP = [...personnel];
                            newP[idx].afastado = val;
                            newP[idx].total = Math.max(0, (newP[idx].sos || 0) + (newP[idx].salvamento || 0) + (newP[idx].dirso || 0) - (newP[idx].afastado || 0));
                            setPersonnel(newP);
                          }}
                        />
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'viaturas' && (
          <div>
            <h2 className="text-sm font-bold text-gray-400 uppercase tracking-widest mb-6 flex items-center gap-2"><CarFront className="w-5 h-5 text-blue-400"/> VIATURAS</h2>
            <div className="space-y-4">
              {vehicles.map((v, idx) => (
                <div key={idx} className="p-4 sm:p-6 border border-gray-100 bg-gray-50 rounded-2xl flex items-center justify-between hover:border-blue-100 transition-all gap-2">
                  <div className="flex-1 min-w-0">
                    <input 
                      type="text" 
                      className="text-sm sm:text-base font-bold text-gray-700 bg-transparent border-b border-dashed border-gray-300 focus:border-blue-500 p-1 w-full outline-none" 
                      value={v.prefix} 
                      onChange={e => {
                        const newV = [...vehicles]; newV[idx].prefix = e.target.value; setVehicles(newV);
                      }}
                      placeholder="Prefixo"
                    />
                  </div>
                  <div className="flex flex-col gap-1 sm:gap-1.5 bg-white border border-gray-100 rounded-lg p-1 shadow-sm flex-shrink-0">
                    <button onClick={() => {
                      const newV = [...vehicles]; newV[idx].is_operational = true; setVehicles(newV);
                    }} className={`px-2 py-1.5 sm:px-4 sm:py-1.5 rounded-md text-[11px] sm:text-sm font-bold transition-colors ${v.is_operational ? 'bg-blue-50 text-blue-600' : 'text-gray-500 hover:bg-gray-50'}`}>Operacional</button>
                    <button onClick={() => {
                      const newV = [...vehicles]; newV[idx].is_operational = false; setVehicles(newV);
                    }} className={`px-2 py-1.5 sm:px-4 sm:py-1.5 rounded-md text-[11px] sm:text-sm font-bold transition-colors ${!v.is_operational ? 'bg-red-50 text-red-500' : 'text-gray-500 hover:bg-gray-50'}`}>Baixada</button>
                  </div>
                  <button onClick={() => {
                    const newV = vehicles.filter((_, i) => i !== idx);
                    setVehicles(newV);
                  }} className="text-gray-300 hover:text-red-500 p-1 ml-1 transition-colors">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                  </button>
                </div>
              ))}
            </div>
            <button 
              onClick={() => {
                setVehicles([...vehicles, { id: 'v_' + Date.now(), prefix: 'NOVA VTR', organization_id: orgId, is_operational: true, is_lent: false, observations: '' }]);
              }}
              className="mt-6 w-full py-3 rounded-xl border border-dashed border-gray-300 text-gray-500 font-bold text-sm hover:border-blue-400 hover:text-blue-500 transition-colors flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" /> ADICIONAR VIATURA
            </button>
          </div>
        )}

        {activeTab === 'equipamentos' && (
          <div>
            <h2 className="text-sm font-bold text-gray-400 uppercase tracking-widest mb-6 flex items-center gap-2"><Activity className="w-5 h-5 text-blue-400"/> EQUIPAMENTOS</h2>
            <div className="overflow-x-auto bg-gray-50 rounded-2xl p-4 border border-gray-100">
              <table className="w-full text-left">
                <thead>
                  <tr className="text-[10px] text-gray-400 uppercase tracking-wider">
                    <th className="px-4 py-3">Material</th>
                    <th className="px-4 py-3 text-center">Total</th>
                    <th className="px-4 py-3 text-center bg-blue-50/50 rounded-tl-lg">Na VTR</th>
                    <th className="px-4 py-3 text-center bg-blue-50/50 border-r border-gray-100">Na Rsv</th>
                    <th className="px-4 py-3 text-center bg-green-50/50">Op.</th>
                    <th className="px-4 py-3 text-center bg-red-50/50 rounded-tr-lg">Baixado</th>
                  </tr>
                </thead>
                <tbody className="text-sm text-gray-600">
                  {equipment.map((e, idx) => (
                    <tr key={idx} className="border-t border-gray-100 hover:bg-white transition-colors">
                      <td className="px-4 py-4 font-medium text-gray-700">{e.name}</td>
                      <td className="px-4 py-4 text-center font-bold">{(e.qty_on_vehicle || 0) + (e.qty_in_reserve || 0)}</td>
                      <td className="p-2">
                        <NumberInputWithStepper
                          min={0}
                          value={e.qty_on_vehicle}
                          className="w-20 mx-auto block"
                          onChange={val => {
                            const newE = [...equipment]; 
                            newE[idx].qty_on_vehicle = val; 
                            let total = (newE[idx].qty_on_vehicle || 0) + (newE[idx].qty_in_reserve || 0);
                            newE[idx].qty_total = total;
                            if ((newE[idx].qty_operational || 0) + (newE[idx].qty_lowered || 0) > total) {
                              if (newE[idx].qty_operational > total) {
                                newE[idx].qty_operational = total;
                                newE[idx].qty_lowered = 0;
                              } else {
                                newE[idx].qty_lowered = total - (newE[idx].qty_operational || 0);
                              }
                            }
                            setEquipment(newE);
                          }}
                        />
                      </td>
                      <td className="p-2 border-r border-gray-100">
                        <NumberInputWithStepper
                          min={0}
                          value={e.qty_in_reserve}
                          className="w-20 mx-auto block"
                          onChange={val => {
                            const newE = [...equipment]; 
                            newE[idx].qty_in_reserve = val; 
                            let total = (newE[idx].qty_on_vehicle || 0) + (newE[idx].qty_in_reserve || 0);
                            newE[idx].qty_total = total; 
                            if ((newE[idx].qty_operational || 0) + (newE[idx].qty_lowered || 0) > total) {
                              if (newE[idx].qty_operational > total) {
                                newE[idx].qty_operational = total;
                                newE[idx].qty_lowered = 0;
                              } else {
                                newE[idx].qty_lowered = total - (newE[idx].qty_operational || 0);
                              }
                            }
                            setEquipment(newE);
                          }}
                        />
                      </td>
                      <td className="p-2">
                        <NumberInputWithStepper
                          min={0}
                          value={e.qty_operational}
                          className="w-20 mx-auto block"
                          onChange={val => {
                            const newE = [...equipment]; 
                            let total = (newE[idx].qty_on_vehicle || 0) + (newE[idx].qty_in_reserve || 0);
                            let valNum = val;
                            if (valNum + newE[idx].qty_lowered > total) {
                              valNum = Math.max(0, total - newE[idx].qty_lowered);
                            }
                            newE[idx].qty_operational = valNum; 
                            setEquipment(newE);
                          }}
                        />
                      </td>
                      <td className="p-2">
                        <NumberInputWithStepper
                          min={0}
                          value={e.qty_lowered}
                          className="w-20 mx-auto block"
                          onChange={val => {
                            const newE = [...equipment]; 
                            let total = (newE[idx].qty_on_vehicle || 0) + (newE[idx].qty_in_reserve || 0);
                            let valNum = val;
                            if (newE[idx].qty_operational + valNum > total) {
                              valNum = Math.max(0, total - newE[idx].qty_operational);
                            }
                            newE[idx].qty_lowered = valNum; 
                            setEquipment(newE);
                          }}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'ocorrencias' && (
          <div>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-sm font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-blue-400"/> OCORRÊNCIAS DO DIA
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6 mb-8">
              <div className="p-6 bg-gray-50 rounded-2xl border border-gray-100">
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">Total de Ocorrências</label>
                <div className="text-2xl font-bold text-gray-700 mb-6">
                  {(Number(occurrences.rescue_count) || 0) + (Number(occurrences.sos_count) || 0) + (Number(occurrences.dirso_count) || 0)}
                </div>
                
                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">Desses, Inc. Florestal:</label>
                <div className="text-lg font-bold text-gray-600">
                  {(Number(occurrences.wildfire_count) || 0) + (Number(occurrences.dirso_wildfire_count) || 0)}
                </div>
              </div>
              <div className="p-6 bg-gray-50 rounded-2xl border border-gray-100">
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">Salvamento</label>
                <NumberInputWithStepper
                  min={0}
                  value={occurrences.rescue_count}
                  className="w-full"
                  onChange={val => setOccurrences({...occurrences, rescue_count: val})}
                />
              </div>
              <div className="p-6 bg-gray-50 rounded-2xl border border-gray-100">
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">SOS / Socorro</label>
                <NumberInputWithStepper
                  min={0}
                  value={occurrences.sos_count}
                  className="w-full"
                  onChange={val => {
                    setOccurrences({...occurrences, sos_count: val, wildfire_count: Math.min(occurrences.wildfire_count || 0, val)});
                  }}
                />
                
                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mt-5 mb-2">Desses, Incêndio Florestal:</label>
                <NumberInputWithStepper
                  min={0}
                  value={occurrences.wildfire_count}
                  className="w-full"
                  onChange={val => {
                    const newVal = Math.min(val, occurrences.sos_count || 0);
                    setOccurrences({...occurrences, wildfire_count: newVal});
                  }}
                />
              </div>
              <div className="p-6 bg-gray-50 rounded-2xl border border-gray-100">
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">Equipes DIRSO</label>
                <NumberInputWithStepper
                  min={0}
                  value={occurrences.dirso_count}
                  className="w-full"
                  onChange={val => {
                    setOccurrences({...occurrences, dirso_count: val, dirso_wildfire_count: Math.min(occurrences.dirso_wildfire_count || 0, val)});
                  }}
                />
                
                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mt-5 mb-2">Desses, Incêndio Florestal:</label>
                <NumberInputWithStepper
                  min={0}
                  value={occurrences.dirso_wildfire_count || 0}
                  className="w-full"
                  onChange={val => {
                    const newVal = Math.min(val, occurrences.dirso_count || 0);
                    setOccurrences({...occurrences, dirso_wildfire_count: newVal});
                  }}
                />
              </div>
            </div>
            
            <div className="mb-4">
              <div className="flex justify-between items-center mb-4">
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider">Ocorrências de maior relevância</label>
                <button 
                  onClick={() => {
                    setEditingOccIdx(null);
                    setCurrentOcc({ number: "", nature: "", departure_time: "", arrival_time: "", return_time: "", location: "", observations: "" });
                    setShowOccurrenceModal(true);
                  }} 
                  className="flex items-center gap-1 text-sm bg-blue-50 text-blue-600 px-3 py-1.5 rounded-lg hover:bg-blue-100 transition-colors font-medium"
                >
                  <Plus className="w-4 h-4" /> Nova
                </button>
              </div>
              
              <div className="space-y-3">
                {(occurrences.relevant_occurrences || []).map((occ: any, idx: number) => (
                  <div key={idx} className="p-4 border border-gray-100 bg-gray-50 rounded-xl flex items-center justify-between hover:border-blue-100 transition-all cursor-pointer" onClick={() => {
                    setEditingOccIdx(idx);
                    setCurrentOcc(occ);
                    setShowOccurrenceModal(true);
                  }}>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3 mb-1">
                        <span className="font-semibold text-gray-700 text-sm truncate">{occ.nature || 'Sem Natureza'}</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 bg-gray-200 text-gray-600 rounded-full">Nº {occ.number || '--'}</span>
                      </div>
                      <div className="flex items-center gap-4 text-xs text-gray-500">
                        <span className="flex items-center gap-1"><MapPin className="w-3 h-3" /> {occ.location || 'Local não informado'}</span>
                        <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {occ.departure_time || '--:--'} às {occ.return_time || '--:--'}</span>
                      </div>
                    </div>
                    <button className="text-gray-400 hover:text-blue-600 p-2">
                      <Edit className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                {(!occurrences.relevant_occurrences || occurrences.relevant_occurrences.length === 0) && (
                  <div className="text-center py-8 bg-gray-50 border border-gray-100 border-dashed rounded-xl text-gray-400 text-sm">
                    Nenhuma ocorrência de vulto registrada.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'obs' && (
          <div>
            <h2 className="text-sm font-bold text-gray-400 uppercase tracking-widest mb-6 flex items-center gap-2"><ClipboardList className="w-5 h-5 text-blue-400"/> OBSERVAÇÕES GERAIS</h2>
            <textarea 
              rows={8} 
              className="w-full border-gray-200 bg-gray-50 rounded-xl text-sm p-5 focus:ring-2 focus:ring-blue-100 outline-none transition-all" 
              placeholder="Digite aqui observações gerais do plantão..."
              value={generalObservations}
              onChange={e => setGeneralObservations(e.target.value)}
            ></textarea>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 p-2.5 sm:p-4 z-10 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.02)]">
        <div className="max-w-4xl mx-auto grid grid-cols-3 gap-1.5 sm:gap-3">
          <button 
            onClick={generateWhatsApp} 
            className={`w-full px-2 sm:px-4 py-2 sm:py-2.5 text-white rounded-lg text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1 sm:gap-2 shadow-sm border cursor-pointer ${
              copiedBtn === 'whatsapp' 
                ? 'bg-emerald-700 border-emerald-700 ring-2 ring-emerald-300 scale-105' 
                : 'bg-[#25D366] hover:bg-[#1ebd5a] border-[#25D366]'
            }`} 
            title="Copiar resumo do WhatsApp"
          >
            {copiedBtn === 'whatsapp' ? <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-white" /> : <Phone className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />}
            <span className="truncate">{copiedBtn === 'whatsapp' ? 'Copiado! ✓' : <><span className="hidden xs:inline sm:inline">Rel. </span>WhatsApp</>}</span>
          </button>

          <button 
            onClick={generateTextReport} 
            className={`w-full px-2 sm:px-4 py-2 sm:py-2.5 text-white rounded-lg text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1 sm:gap-2 shadow-sm cursor-pointer ${
              copiedBtn === 'completo' 
                ? 'bg-blue-800 ring-2 ring-blue-300 scale-105' 
                : 'bg-blue-600 hover:bg-blue-700'
            }`} 
            title="Copiar relatório formatado completo"
          >
            {copiedBtn === 'completo' ? <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-white" /> : <FileText className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />}
            <span className="truncate">{copiedBtn === 'completo' ? 'Copiado! ✓' : <><span className="hidden xs:inline sm:inline">Rel. </span>Completo</>}</span>
          </button>

          <button 
            onClick={() => saveReport('completed')} 
            className={`w-full px-2 sm:px-4 py-2 sm:py-2.5 text-white rounded-lg text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1 sm:gap-2 shadow-sm cursor-pointer ${
              copiedBtn === 'enviar' 
                ? 'bg-emerald-800 ring-2 ring-emerald-300 scale-105' 
                : 'bg-emerald-600 hover:bg-emerald-700'
            }`}
            title="Enviar relatório completo para o Supervisor (Altera semáforo para VERDE)"
          >
            {copiedBtn === 'enviar' ? <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-white" /> : <Send className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />}
            <span className="truncate">{copiedBtn === 'enviar' ? 'Enviado! ✓' : 'Enviar'}</span>
          </button>
        </div>
      </div>

      {showOccurrenceModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl flex flex-col max-h-[90vh]">
            <div className="flex justify-between items-center p-5 border-b border-gray-100">
              <h3 className="font-bold text-gray-800">{editingOccIdx !== null ? 'Editar Ocorrência' : 'Nova Ocorrência'}</h3>
              <button onClick={() => setShowOccurrenceModal(false)} className="text-gray-400 hover:text-gray-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Nº da ocorrência</label>
                  <input type="text" className="w-full border border-gray-200 rounded-lg py-2.5 px-3 text-sm focus:ring-2 focus:ring-blue-100 outline-none" value={currentOcc.number} onChange={e => setCurrentOcc({...currentOcc, number: e.target.value})} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Natureza</label>
                  <input type="text" className="w-full border border-gray-200 rounded-lg py-2.5 px-3 text-sm focus:ring-2 focus:ring-blue-100 outline-none" value={currentOcc.nature} onChange={e => setCurrentOcc({...currentOcc, nature: e.target.value})} />
                </div>
              </div>
              
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Saída</label>
                  <input type="time" className="w-full border border-gray-200 rounded-lg py-2.5 px-3 text-sm focus:ring-2 focus:ring-blue-100 outline-none" value={currentOcc.departure_time} onChange={e => setCurrentOcc({...currentOcc, departure_time: e.target.value})} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Chegada local</label>
                  <input type="time" className="w-full border border-gray-200 rounded-lg py-2.5 px-3 text-sm focus:ring-2 focus:ring-blue-100 outline-none" value={currentOcc.arrival_time} onChange={e => setCurrentOcc({...currentOcc, arrival_time: e.target.value})} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Retorno</label>
                  <input type="time" className="w-full border border-gray-200 rounded-lg py-2.5 px-3 text-sm focus:ring-2 focus:ring-blue-100 outline-none" value={currentOcc.return_time} onChange={e => setCurrentOcc({...currentOcc, return_time: e.target.value})} />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Local</label>
                <input type="text" className="w-full border border-gray-200 rounded-lg py-2.5 px-3 text-sm focus:ring-2 focus:ring-blue-100 outline-none" value={currentOcc.location} onChange={e => setCurrentOcc({...currentOcc, location: e.target.value})} />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Observações</label>
                <textarea rows={4} className="w-full border border-gray-200 rounded-lg py-2.5 px-3 text-sm focus:ring-2 focus:ring-blue-100 outline-none resize-none" value={currentOcc.observations} onChange={e => setCurrentOcc({...currentOcc, observations: e.target.value})}></textarea>
              </div>
            </div>
            
            <div className="p-5 border-t border-gray-100 bg-gray-50 rounded-b-2xl flex justify-end gap-3">
              <button onClick={() => setShowOccurrenceModal(false)} className="px-5 py-2 text-sm font-medium text-gray-600 hover:text-gray-800 transition-colors">Cancelar</button>
              <button onClick={() => {
                const newArr = [...(occurrences.relevant_occurrences || [])];
                if (editingOccIdx !== null) {
                  newArr[editingOccIdx] = currentOcc;
                } else {
                  newArr.push(currentOcc);
                }
                setOccurrences({...occurrences, relevant_occurrences: newArr});
                setShowOccurrenceModal(false);
              }} className="px-5 py-2 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-sm">
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
