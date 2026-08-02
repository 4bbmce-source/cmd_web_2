import React, { useState } from "react";
import { Link } from "wouter";
import { useAuth } from "../context/AuthContext";
import { UserCheck, Shield, Building2, LogOut, LayoutGrid } from "lucide-react";

export default function UserHeader() {
  const { currentUser, logout } = useAuth();

  // Fallback se currentUser for nulo por algum motivo, apesar das rotas protegidas
  if (!currentUser) return null;

  return (
    <div className="bg-slate-900 text-white border-b border-slate-800 py-2 px-3 sm:px-4 shadow-sm">
      <div className="max-w-6xl mx-auto flex flex-row items-center justify-between gap-2 text-xs">
        {/* User Info */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap min-w-0">
          <span className="text-slate-400 items-center gap-1 font-medium hidden xs:inline-flex">
            <UserCheck className="w-3.5 h-3.5 text-blue-400 shrink-0" />
            Militar:
          </span>
          <span className="font-semibold text-white truncate max-w-[120px] sm:max-w-none">{currentUser.nomeGuerra}</span>
          
          <div className="flex items-center gap-1">
            <span
              className={`px-1.5 sm:px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                currentUser.role === "supervisor"
                  ? "bg-purple-900/80 text-purple-200 border border-purple-700/50"
                  : "bg-blue-900/80 text-blue-200 border border-blue-700/50"
              }`}
            >
              {currentUser.role === "supervisor" ? "Supervisor" : "Fiscal"}
            </span>
            {currentUser.isAdmin && (
              <span className="px-1.5 sm:px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-red-900/80 text-red-200 border border-red-700/50 flex items-center gap-1">
                <Shield className="w-3 h-3 text-red-400" /> Admin
              </span>
            )}
          </div>

          <span className="text-slate-400 text-[11px] items-center gap-1 border-l border-slate-700 pl-2 ml-0.5 hidden sm:flex">
            <Building2 className="w-3 h-3 text-slate-400 shrink-0" />
            OBM: <strong className="text-slate-200">{currentUser.unidadeNome}</strong>
          </span>
        </div>

        {/* Profile / Actions - Always right-aligned */}
        <div className="flex items-center gap-2 shrink-0 ml-auto">
          <button
            onClick={logout}
            className="flex items-center gap-1.5 bg-slate-800 hover:bg-red-900/80 hover:text-red-200 hover:border-red-700/50 text-slate-200 px-2.5 sm:px-3 py-1 rounded-md border border-slate-700 transition-colors text-xs font-medium cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sair
          </button>
        </div>
      </div>
    </div>
  );
}
