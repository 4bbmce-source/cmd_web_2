import React, { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import {
  Mail,
  ArrowLeft,
  CheckCircle2,
  ShieldAlert,
  User,
  Lock,
  Key,
  ExternalLink,
  Copy,
  Check,
  Send,
  ShieldCheck,
  Building2,
  Eye,
  EyeOff
} from "lucide-react";
import { useAuth, UserProfile } from "../context/AuthContext";
import { formatMatricula, validatePassword, normalizeEmail } from "../lib/utils";
import { sendPasswordResetEmail, createUserWithEmailAndPassword } from "firebase/auth";
import { getFirebaseAuth } from "../lib/firebase";

type Step = "identify" | "email-sent" | "create-password" | "success";

export default function FirstAccess() {
  const { personnelList, updatePersonnel } = useAuth();
  const [, setLocation] = useLocation();

  // State
  const [step, setStep] = useState<Step>("identify");
  const [matricula, setMatricula] = useState("");
  const [email, setEmail] = useState("");
  const [foundUser, setFoundUser] = useState<UserProfile | null>(null);

  // Password creation state
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Feedback & Copy state
  const [errorMessage, setErrorMessage] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);
  const [activationToken, setActivationToken] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);

  // Parse query params on load (e.g. ?matricula=444444-1-F or ?token=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paramMatricula = params.get("matricula");
    const paramToken = params.get("token");

    if (paramMatricula) {
      const formatted = formatMatricula(paramMatricula);
      setMatricula(formatted);
      const user = personnelList.find(p => p.matricula === formatted.trim());
      if (user) {
        setFoundUser(user);
        if (user.email) setEmail(user.email);
      }
    }

    if (paramToken) {
      setActivationToken(paramToken);
      // Try to match user from token if available
      try {
        const decoded = atob(paramToken);
        const [tokMatricula, tokEmail] = decoded.split(":");
        if (tokMatricula) {
          const user = personnelList.find(p => p.matricula === tokMatricula);
          if (user) {
            setFoundUser(user);
            setMatricula(user.matricula);
            if (tokEmail) setEmail(tokEmail);
            setStep("create-password");
          }
        }
      } catch (e) {
        // Fallback
      }
    }
  }, [personnelList]);

  // Real-time lookup when user types matricula
  const handleMatriculaChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = formatMatricula(e.target.value);
    setMatricula(val);

    const clean = val.trim();
    if (clean.length >= 8) {
      const matched = personnelList.find(p => p.matricula === clean);
      if (matched) {
        setFoundUser(matched);
        setErrorMessage("");
        if (matched.email && !email) {
          setEmail(matched.email);
        }
      } else {
        setFoundUser(null);
        setErrorMessage("Matrícula não existe no sistema.");
      }
    } else {
      setFoundUser(null);
      setErrorMessage("");
    }
  };

  // Step 1 Submission: Validate Matricula & Email -> Send Real Firebase Auth Password Email
  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");

    if (!matricula) {
      setErrorMessage("Por favor, digite sua matrícula.");
      return;
    }

    const cleanMatricula = matricula.trim();
    const user = personnelList.find(p => p.matricula === cleanMatricula);

    if (!user) {
      setErrorMessage("Matrícula não existe no sistema.");
      return;
    }

    if (!email || !email.includes("@")) {
      setErrorMessage("Informe um endereço de e-mail válido para receber a notificação.");
      return;
    }

    const normTargetEmail = normalizeEmail(email);
    const existingEmailUser = personnelList.find(p => p.id !== user.id && normalizeEmail(p.email) === normTargetEmail);
    if (existingEmailUser) {
      setErrorMessage(`O e-mail "${email}" já está cadastrado no sistema. Cada e-mail deve ser único.`);
      return;
    }

    setFoundUser(user);

    // Update email in memory/user if not set
    updatePersonnel(user.id, { email });

    // Generate token encoded as base64 (matricula:email:timestamp)
    const token = btoa(`${user.matricula}:${email}:${Date.now()}`);
    setActivationToken(token);

    // Trigger Firebase Auth Email Reset
    setSendingEmail(true);
    try {
      const authInstance = getFirebaseAuth();
      await sendPasswordResetEmail(authInstance, email);
    } catch (err: any) {
      if (err.code === "auth/user-not-found") {
        try {
          const authInstance = getFirebaseAuth();
          const tempPass = "CmdWeb#" + Math.random().toString(36).substring(2, 10) + "!";
          await createUserWithEmailAndPassword(authInstance, email, tempPass);
          await sendPasswordResetEmail(authInstance, email);
        } catch (createErr) {
          console.warn("Aviso ao criar usuário Firebase Auth:", createErr);
        }
      } else {
        console.warn("Aviso ao enviar e-mail via Firebase Auth:", err);
      }
    } finally {
      setSendingEmail(false);
    }

    // Transition to Step 2 (Confirmation)
    setStep("email-sent");
  };

  // Direct Password Creation
  const handleOpenPasswordCreation = () => {
    setStep("create-password");
  };

  // Copy activation link
  const handleCopyLink = () => {
    const link = `${window.location.origin}/primeiro-acesso?token=${activationToken}`;
    navigator.clipboard.writeText(link);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 3000);
  };

  // Password requirement checks
  const passLength = newPassword.length >= 6;
  const passHasLetter = /[a-zA-Z]/.test(newPassword);
  const passHasNumber = /[0-9]/.test(newPassword);
  const passHasSymbol = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(newPassword);
  const passMatch = newPassword.length > 0 && newPassword === confirmPassword;

  // Step 3 Submission: Save password and activate account
  const handleSavePassword = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");

    if (!newPassword || !confirmPassword) {
      setErrorMessage("Preencha a nova senha e a confirmação.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage("As senhas não coincidem. Digite novamente.");
      return;
    }

    const passValidation = validatePassword(newPassword);
    if (!passValidation.isValid) {
      setErrorMessage(passValidation.error || "A senha não atende aos requisitos de segurança.");
      return;
    }

    if (!foundUser) {
      setErrorMessage("Usuário não identificado. Tente novamente desde o início.");
      return;
    }

    const normTargetEmail = normalizeEmail(email);
    const existingEmailUser = personnelList.find(p => p.id !== foundUser.id && normalizeEmail(p.email) === normTargetEmail);
    if (existingEmailUser) {
      setErrorMessage(`O e-mail "${email}" já está cadastrado para o militar ${existingEmailUser.nomeGuerra}. Cada e-mail deve ser único.`);
      return;
    }

    // Update user in context with new password, email, and active status
    updatePersonnel(foundUser.id, {
      email,
      password: newPassword,
      status: "active",
      activatedAt: new Date().toISOString()
    });

    setStep("success");
  };

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 sm:p-6 font-sans text-gray-800">
      <div className="max-w-xl w-full bg-white rounded-3xl border border-gray-200/80 shadow-2xl overflow-hidden transition-all duration-300">
        
        {/* Header bar */}
        <div className="bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-700 p-6 text-white relative">
          <div className="flex items-center justify-between mb-4">
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 text-xs text-blue-100 hover:text-white bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-full transition-colors font-medium"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Login
            </Link>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center border border-white/20 shrink-0">
              <ShieldCheck className="w-7 h-7 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">Primeiro Acesso e Recuperação de Senha</h1>
            </div>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 sm:p-8">
          
          {/* Error Banner */}
          {errorMessage && (
            <div className="mb-6 p-4 bg-red-50 text-red-700 rounded-2xl border border-red-200 flex items-start gap-3 text-xs leading-relaxed animate-in fade-in">
              <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <p>{errorMessage}</p>
            </div>
          )}

          {/* STEP 1: IDENTIFY MATRICULA & EMAIL */}
          {step === "identify" && (
            <form onSubmit={handleSendNotification} className="space-y-6">
              <div>
                <h2 className="text-base font-bold text-gray-800 mb-1 flex items-center gap-2">
                  <User className="w-5 h-5 text-blue-600" /> Inserir Matrícula
                </h2>
                <p className="text-xs text-gray-500 mb-4">
                  Digite sua matrícula para validar seu acesso.
                </p>

                <div className="relative">
                  <input
                    type="text"
                    required
                    value={matricula}
                    onChange={handleMatriculaChange}
                    placeholder="Ex: 000001-1-A ou 444444-1-F"
                    maxLength={10}
                    className={`w-full pl-4 pr-12 py-3.5 bg-gray-50 border rounded-2xl outline-none focus:ring-2 font-mono text-base font-bold text-gray-800 transition-all uppercase ${
                      foundUser
                        ? "border-emerald-500 focus:ring-emerald-500 bg-emerald-50/20"
                        : errorMessage && matricula.length >= 8
                        ? "border-red-400 focus:ring-red-400 bg-red-50/20"
                        : "border-gray-200 focus:ring-blue-500 focus:bg-white"
                    }`}
                  />
                  <div className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none">
                    {foundUser ? (
                      <CheckCircle2 className="w-6 h-6 text-emerald-600 animate-in zoom-in-75 duration-200" />
                    ) : (
                      <span className="text-gray-400 font-mono text-xs">Padrão BMCE</span>
                    )}
                  </div>
                </div>

                {/* Valid Matricula Check Icon Indicator */}
                {foundUser && (
                  <div className="mt-2.5 inline-flex items-center gap-2 px-3 py-1.5 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl text-xs font-semibold animate-in fade-in">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Militar localizados: {foundUser.nomeGuerra}</span>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                  <Mail className="w-4 h-4 text-blue-600" /> E-mail para Notificação e Ativação *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="seu.email@bombeiros.ce.gov.br"
                  className="w-full px-4 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all text-sm text-gray-800"
                />
                <p className="text-[11px] text-gray-500 mt-1.5">
                  Este e-mail receberá a notificação oficial para criação da sua senha única e exclusiva.
                </p>
              </div>

              <button
                type="submit"
                disabled={sendingEmail}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-4 px-6 rounded-2xl flex items-center justify-center gap-2 transition-all shadow-md hover:shadow-lg cursor-pointer text-sm disabled:opacity-50"
              >
                <Send className="w-4 h-4" /> {sendingEmail ? "Enviando e-mail..." : "Enviar Notificação"}
              </button>
            </form>
          )}

          {/* STEP 2: CLEAN CONFIRMATION OF EMAIL SENT */}
          {step === "email-sent" && (
            <div className="space-y-6 animate-in fade-in zoom-in-95 duration-200">
              <div className="p-6 bg-emerald-50/80 border border-emerald-200 rounded-2xl text-center space-y-3">
                <div className="w-14 h-14 bg-emerald-100 rounded-2xl flex items-center justify-center mx-auto text-emerald-600">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-bold text-emerald-950">E-mail de Notificação Enviado!</h3>
                <p className="text-sm text-emerald-800 max-w-md mx-auto leading-relaxed">
                  As instruções de ativação foram enviadas para o endereço de e-mail <strong className="font-mono text-emerald-900">{email}</strong>.
                </p>
                <p className="text-xs text-emerald-700 max-w-md mx-auto">
                  Por favor, verifique sua caixa de entrada e a pasta de <strong>Lixo Eletrônico / Spam</strong>.
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-4">
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Ações Disponíveis</h4>
                
                <div className="flex flex-col sm:flex-row items-center gap-3">
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="w-full sm:w-1/2 inline-flex items-center justify-center gap-2 text-slate-700 hover:text-blue-600 font-semibold bg-white border border-slate-200 px-4 py-3 rounded-xl transition-colors cursor-pointer text-xs shadow-sm"
                  >
                    {copiedLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    {copiedLink ? "Link Copiado!" : "Copiar Link de Ativação"}
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenPasswordCreation}
                    className="w-full sm:w-1/2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs py-3 px-4 rounded-xl transition-all shadow hover:shadow-md cursor-pointer inline-flex items-center justify-center gap-2"
                  >
                    <Key className="w-4 h-4" /> Cadastrar Senha Agora
                  </button>
                </div>
              </div>

              <div className="text-center pt-2">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-blue-600 font-medium transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Voltar para a Tela de Login
                </Link>
              </div>
            </div>
          )}

          {/* STEP 3: CREATE UNIQUE PASSWORD */}
          {step === "create-password" && (
            <form onSubmit={handleSavePassword} className="space-y-6 animate-in fade-in zoom-in-95 duration-200">

              <div>
                <div className="flex items-center gap-2 mb-1">
                  <div className="p-1.5 bg-blue-100 text-blue-700 rounded-lg">
                    <Key className="w-5 h-5" />
                  </div>
                  <h2 className="text-base font-bold text-gray-800">Criar Sua Senha Única e Exclusiva</h2>
                </div>
                <p className="text-xs text-gray-500">
                  Cadastre uma senha de acesso estritamente pessoal para a matrícula <strong className="font-mono text-gray-800">{matricula}</strong>.
                </p>
              </div>

              {/* Password Requirements Checklist */}
              <div className="p-4 bg-gray-50 rounded-2xl border border-gray-200 space-y-2">
                <span className="text-[11px] font-bold text-gray-600 uppercase tracking-wider block mb-1">
                  Requisitos Obrigatórios de Segurança:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className={`flex items-center gap-1.5 ${passLength ? 'text-emerald-700 font-semibold' : 'text-gray-500'}`}>
                    <CheckCircle2 className={`w-4 h-4 ${passLength ? 'text-emerald-600' : 'text-gray-300'}`} />
                    Mínimo 6 caracteres
                  </div>
                  <div className={`flex items-center gap-1.5 ${passHasLetter ? 'text-emerald-700 font-semibold' : 'text-gray-500'}`}>
                    <CheckCircle2 className={`w-4 h-4 ${passHasLetter ? 'text-emerald-600' : 'text-gray-300'}`} />
                    Pelo menos 1 letra
                  </div>
                  <div className={`flex items-center gap-1.5 ${passHasNumber ? 'text-emerald-700 font-semibold' : 'text-gray-500'}`}>
                    <CheckCircle2 className={`w-4 h-4 ${passHasNumber ? 'text-emerald-600' : 'text-gray-300'}`} />
                    Pelo menos 1 número
                  </div>
                  <div className={`flex items-center gap-1.5 ${passHasSymbol ? 'text-emerald-700 font-semibold' : 'text-gray-500'}`}>
                    <CheckCircle2 className={`w-4 h-4 ${passHasSymbol ? 'text-emerald-600' : 'text-gray-300'}`} />
                    1 caractere especial (!@#$)
                  </div>
                </div>
              </div>

              {/* Password Fields */}
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                    Nova Senha *
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      value={newPassword}
                      onChange={e => setNewPassword(e.target.value)}
                      placeholder="Digite sua nova senha"
                      className="w-full pl-4 pr-12 py-3 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all text-sm text-gray-800"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 pr-4 flex items-center text-gray-400 hover:text-gray-600 transition-colors cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                    Confirmar Nova Senha *
                  </label>
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    placeholder="Repita a nova senha exatamente igual"
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all text-sm text-gray-800"
                  />
                  {confirmPassword.length > 0 && (
                    <p className={`text-[11px] mt-1 font-medium ${passMatch ? 'text-emerald-600' : 'text-red-500'}`}>
                      {passMatch ? "✓ Senhas coincidem" : "✗ Senhas não coincidem"}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="submit"
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-4 px-6 rounded-2xl flex items-center justify-center gap-2 transition-all shadow-md hover:shadow-lg cursor-pointer text-sm"
              >
                <CheckCircle2 className="w-5 h-5" /> Salvar Senha e Ativar Conta
              </button>
            </form>
          )}

          {/* STEP 4: SUCCESS CONFIRMATION */}
          {step === "success" && (
            <div className="text-center py-4 space-y-6 animate-in fade-in zoom-in-95 duration-200">
              <div className="w-20 h-20 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-inner border-4 border-emerald-50">
                <CheckCircle2 className="w-12 h-12" />
              </div>

              <div>
                <h2 className="text-2xl font-bold text-gray-800">Conta Ativada com Sucesso!</h2>
                <p className="text-xs text-gray-600 mt-2 max-w-md mx-auto leading-relaxed">
                  Sua senha única e exclusiva foi registrada com segurança. O e-mail <strong className="text-gray-800 font-mono">{email}</strong> e a matrícula <strong className="text-gray-800 font-mono">{matricula}</strong> estão ativos no ComandoWeb.
                </p>
              </div>

              <div className="p-4 bg-gray-50 rounded-2xl border border-gray-200 text-left text-xs space-y-1.5 max-w-sm mx-auto">
                <div className="flex justify-between"><span className="text-gray-400 font-medium">Militar:</span> <strong className="text-gray-800">{foundUser?.nomeGuerra}</strong></div>
                <div className="flex justify-between"><span className="text-gray-400 font-medium">Matrícula:</span> <strong className="font-mono text-gray-800">{matricula}</strong></div>
                <div className="flex justify-between"><span className="text-gray-400 font-medium">Função:</span> <span className="uppercase font-bold text-blue-600">{foundUser?.role}</span></div>
                <div className="flex justify-between"><span className="text-gray-400 font-medium">Unidade:</span> <span className="font-medium text-gray-800">{foundUser?.unidadeNome}</span></div>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setLocation("/login")}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-4 px-6 rounded-2xl transition-all shadow-md hover:shadow-lg cursor-pointer text-sm flex items-center justify-center gap-2"
                >
                  Ir para o Login Agora <Lock className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
