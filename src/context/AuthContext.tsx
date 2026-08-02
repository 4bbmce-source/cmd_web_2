import React, { createContext, useContext, useState, useEffect } from "react";
import { ORGANIZATIONS } from "../lib/constants";
import { useLocation } from "wouter";
import { deduplicatePersonnelList, checkDuplicateUser } from "../lib/utils";

export interface UserProfile {
  id: string;
  nomeGuerra: string;
  matricula: string;
  email?: string;
  password?: string;
  whatsapp?: string;
  unidadeId: string;
  unidadeNome: string;
  role: "fiscal" | "supervisor";
  isAdmin: boolean;
  status?: "active" | "pending";
  activatedAt?: string;
}

const DEFAULT_PERSONNEL: UserProfile[] = [
  {
    id: "p_admin",
    nomeGuerra: "Ten Alencar (Admin Supervisor)",
    matricula: "000001-1-A",
    email: "admin@comandoweb.com",
    password: "Admin@123",
    whatsapp: "(85) 99999-0001",
    unidadeId: "org_1",
    unidadeNome: "1ªCia/4ºBBM",
    role: "supervisor",
    isAdmin: true,
    status: "active"
  },
  {
    id: "p_admin_fiscal",
    nomeGuerra: "Cap Martins (Admin Fiscal)",
    matricula: "000002-1-A",
    email: "adminfiscal@comandoweb.com",
    password: "Admin@123",
    whatsapp: "(85) 99999-0005",
    unidadeId: "org_1",
    unidadeNome: "1ªCia/4ºBBM",
    role: "fiscal",
    isAdmin: true,
    status: "active"
  },
  {
    id: "p_fiscal_1",
    nomeGuerra: "Sgt Silva (Fiscal - Iguatu)",
    matricula: "111111-1-F",
    email: "silva@comandoweb.com",
    password: "Fiscal@123",
    whatsapp: "(85) 99999-0002",
    unidadeId: "org_1",
    unidadeNome: "1ªCia/4ºBBM",
    role: "fiscal",
    isAdmin: false,
    status: "active"
  },
  {
    id: "p_fiscal_2",
    nomeGuerra: "Cb Souza (Fiscal - Tauá)",
    matricula: "222222-1-F",
    email: "souza@comandoweb.com",
    password: "Fiscal@123",
    whatsapp: "(85) 99999-0003",
    unidadeId: "org_2",
    unidadeNome: "3ªCia/4ºBBM",
    role: "fiscal",
    isAdmin: false,
    status: "active"
  },
  {
    id: "p_pending_1",
    nomeGuerra: "Sd Lima (Pendente de Senha - Crateús)",
    matricula: "444444-1-F",
    email: "",
    password: "",
    whatsapp: "(85) 99999-0088",
    unidadeId: "org_2",
    unidadeNome: "3ªCia/4ºBBM",
    role: "fiscal",
    isAdmin: false,
    status: "pending"
  },
  {
    id: "p_supervisor",
    nomeGuerra: "Cap Oliveira (Supervisor)",
    matricula: "333333-1-S",
    email: "oliveira@comandoweb.com",
    password: "Super@123",
    whatsapp: "(85) 99999-0004",
    unidadeId: "org_1",
    unidadeNome: "1ªCia/4ºBBM",
    role: "supervisor",
    isAdmin: false,
    status: "active"
  }
];

interface AuthContextType {
  currentUser: UserProfile | null;
  isAuthenticated: boolean;
  login: (user: UserProfile) => void;
  logout: () => void;
  personnelList: UserProfile[];
  setPersonnelList: React.Dispatch<React.SetStateAction<UserProfile[]>>;
  addPersonnel: (user: UserProfile) => void;
  updatePersonnel: (id: string, updated: Partial<UserProfile>) => void;
  removePersonnel: (id: string) => void;
  orgList: typeof ORGANIZATIONS;
  setOrgList: React.Dispatch<React.SetStateAction<typeof ORGANIZATIONS>>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [, setLocation] = useLocation();

  const [personnelList, setPersonnelList] = useState<UserProfile[]>(() => {
    const saved = localStorage.getItem("comandoweb_personnel_list");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        let parsedList = parsed.map((p: UserProfile) => {
          const defaultUser = DEFAULT_PERSONNEL.find(dp => dp.id === p.id);
          if (defaultUser) {
            // Update to the latest hardcoded credentials for demo accounts
            return {
              ...p,
              nomeGuerra: defaultUser.nomeGuerra,
              matricula: defaultUser.matricula,
              email: defaultUser.email,
              password: defaultUser.password,
              role: defaultUser.role,
              isAdmin: defaultUser.isAdmin
            };
          }
          return p;
        });
        
        // Restaura todos os usuários padrão caso tenham sido removidos acidentalmente por bugs anteriores
        DEFAULT_PERSONNEL.forEach(defaultUser => {
          if (!parsedList.some((p: UserProfile) => p.id === defaultUser.id)) {
            parsedList.push(defaultUser);
          }
        });

        // Garante que exista pelo menos um usuário supervisor com função administrativa
        const hasAdminSupervisor = parsedList.some((p: UserProfile) => p.role === "supervisor" && p.isAdmin);
        if (!hasAdminSupervisor) {
          parsedList.unshift(DEFAULT_PERSONNEL[0]);
        }
        
        return deduplicatePersonnelList(parsedList);
      } catch (e) {
        console.error("Error parsing personnel list", e);
      }
    }
    return deduplicatePersonnelList(DEFAULT_PERSONNEL);
  });

  const [orgList, setOrgList] = useState(() => {
    const saved = localStorage.getItem("comandoweb_org_list");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error("Error parsing org list", e);
      }
    }
    return ORGANIZATIONS;
  });

  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => {
    const savedId = localStorage.getItem("comandoweb_current_user_id");
    const isAuthenticated = localStorage.getItem("comandoweb_is_authenticated") === "true";
    if (isAuthenticated && savedId && personnelList.length > 0) {
      const found = personnelList.find(p => p.id === savedId);
      if (found) return found;
    }
    return null;
  });

  const isAuthenticated = !!currentUser;

  // Save to localStorage
  useEffect(() => {
    localStorage.setItem("comandoweb_personnel_list", JSON.stringify(personnelList));
  }, [personnelList]);

  useEffect(() => {
    localStorage.setItem("comandoweb_org_list", JSON.stringify(orgList));
  }, [orgList]);

  useEffect(() => {
    if (currentUser) {
      localStorage.setItem("comandoweb_current_user_id", currentUser.id);
      localStorage.setItem("comandoweb_is_authenticated", "true");
    } else {
      localStorage.removeItem("comandoweb_current_user_id");
      localStorage.setItem("comandoweb_is_authenticated", "false");
    }
  }, [currentUser]);

  const login = (user: UserProfile) => {
    setCurrentUser(user);
    setLocation("/escolha-painel");
  };

  const logout = () => {
    setCurrentUser(null);
    setLocation("/login");
  };

  const addPersonnel = (user: UserProfile) => {
    setPersonnelList(prev => {
      const check = checkDuplicateUser(prev, user);
      if (check.isDuplicate) {
        console.warn("Attempted to add duplicate user:", check.message);
        return prev;
      }
      return [...prev, user];
    });
  };

  const updatePersonnel = (id: string, updated: Partial<UserProfile>) => {
    setPersonnelList(prev => {
      const target = prev.find(p => p.id === id);
      if (target) {
        const candidate = { ...target, ...updated };
        const check = checkDuplicateUser(prev, candidate);
        if (check.isDuplicate) {
          console.warn("Attempted to update user to a duplicate:", check.message);
          return prev;
        }
      }
      return prev.map(p => (p.id === id ? { ...p, ...updated } : p));
    });
    if (currentUser?.id === id) {
      setCurrentUser(prev => prev ? { ...prev, ...updated } : null);
    }
  };

  const removePersonnel = (id: string) => {
    setPersonnelList(prev => prev.filter(p => p.id !== id));
    if (currentUser?.id === id) {
      logout();
    }
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        isAuthenticated,
        login,
        logout,
        personnelList,
        setPersonnelList,
        addPersonnel,
        updatePersonnel,
        removePersonnel,
        orgList,
        setOrgList
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
