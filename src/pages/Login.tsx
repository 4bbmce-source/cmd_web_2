import React, { useState } from "react";
import { Link, useLocation } from "wouter";
import { ShieldAlert, ArrowRight, ShieldCheck, Mail, Lock, User, Eye, EyeOff } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { formatMatricula } from "../lib/utils";

export default function Login() {
  const { personnelList, login } = useAuth();
  const [, setLocation] = useLocation();
  const [matricula, setMatricula] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const handleMatriculaChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setMatricula(formatMatricula(e.target.value));
  };

  const [pendingUserMatricula, setPendingUserMatricula] = useState<string | null>(null);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setPendingUserMatricula(null);

    if (!matricula || !password) {
      setError("Preencha a matrícula e a senha.");
      return;
    }

    const cleanInputMatricula = matricula.trim();
    const user = personnelList.find(p => p.matricula === cleanInputMatricula);
    if (!user) {
      setError("Matrícula não existe no sistema.");
      return;
    }

    if (!user.password || user.status === "pending") {
      setPendingUserMatricula(user.matricula);
      setError(`A matrícula ${user.matricula} consta no efetivo, mas ainda não possui senha criada.`);
      return;
    }

    if (user.password !== password) {
      setError("Senha incorreta.");
      return;
    }

    login(user);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <div className="max-w-md w-full bg-white rounded-2xl border border-gray-100 shadow-xl overflow-hidden">
        <div className="bg-blue-600 px-6 py-8 text-center">
          <ShieldCheck className="w-16 h-16 text-white mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-white mb-2">ComandoWeb</h1>
          <p className="text-blue-100 text-sm">Gestão Integrada de Prontidão e Emergências Operacionais</p>
        </div>
        
        <div className="p-8">
          <h2 className="text-xl font-bold text-gray-800 mb-6 text-center">Acesso ao Sistema</h2>
          
          {error && (
            <div className="mb-6 p-4 bg-amber-50 text-amber-900 rounded-xl border border-amber-200 flex flex-col gap-3 text-sm">
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 flex-shrink-0 mt-0.5 text-amber-600" />
                <p className="text-xs leading-relaxed">{error}</p>
              </div>
              {pendingUserMatricula && (
                <Link
                  href={`/primeiro-acesso?matricula=${encodeURIComponent(pendingUserMatricula)}`}
                  className="w-full mt-1 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold py-2.5 px-3 rounded-lg text-center transition-colors flex items-center justify-center gap-2"
                >
                  <Mail className="w-4 h-4" /> Validar E-mail
                </Link>
              )}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="block text-sm font-medium text-gray-700">Matrícula</label>
                <span className="text-[11px] font-mono text-gray-400">Padrão: 000000-0-X</span>
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <User className="w-5 h-5 text-gray-400" />
                </div>
                <input
                  type="text"
                  value={matricula}
                  onChange={handleMatriculaChange}
                  placeholder="Ex: 000001-1-A"
                  maxLength={10}
                  className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all text-gray-800 font-mono text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Senha</label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Lock className="w-5 h-5 text-gray-400" />
                </div>
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Sua senha"
                  className="w-full pl-10 pr-12 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all text-gray-800 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600 transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3.5 px-4 rounded-xl flex items-center justify-center gap-2 transition-colors mt-2 cursor-pointer"
            >
              Entrar <ArrowRight className="w-5 h-5" />
            </button>
          </form>

          <div className="mt-6 text-center border-t border-gray-100 pt-6">
            <p className="text-sm text-gray-500 mb-2">Primeiro acesso ou esqueceu a senha?</p>
            <Link href="/primeiro-acesso" className="inline-flex items-center gap-2 text-blue-600 font-semibold hover:text-blue-800 transition-colors">
              <Mail className="w-4 h-4" /> Validar E-mail
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

