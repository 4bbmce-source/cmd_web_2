import { Route, Switch, useLocation } from "wouter";
import { useEffect } from "react";
import EscolhaPainel from "./pages/EscolhaPainel";
import PainelFiscal from "./pages/PainelFiscal";
import PainelSupervisor from "./pages/PainelSupervisor";
import GestaoUsuarios from "./pages/GestaoUsuarios";
import Login from "./pages/Login";
import FirstAccess from "./pages/FirstAccess";
import { AuthProvider, useAuth } from "./context/AuthContext";
import UserHeader from "./components/UserHeader";
import "./lib/firebase"; // initialize firebase

function ProtectedRoutes() {
  const { isAuthenticated } = useAuth();
  const [location, setLocation] = useLocation();

  useEffect(() => {
    if (!isAuthenticated && location !== "/login" && location !== "/primeiro-acesso") {
      setLocation("/login");
    }
  }, [isAuthenticated, location, setLocation]);

  if (!isAuthenticated && location !== "/login" && location !== "/primeiro-acesso") {
    return null; // Or a loading spinner while redirecting
  }

  return (
    <div className="min-h-screen bg-[#f8f9fa] text-[#1a1a1a] font-sans">
      {isAuthenticated && <UserHeader />}
      <Switch>
        <Route path="/login" component={Login} />
        <Route path="/primeiro-acesso" component={FirstAccess} />
        <Route path="/" component={EscolhaPainel} />
        <Route path="/escolha-painel" component={EscolhaPainel} />
        <Route path="/relatorio-operacional" component={PainelFiscal} />
        <Route path="/supervisor" component={PainelSupervisor} />
        <Route path="/gestao-usuarios" component={GestaoUsuarios} />
        <Route>
          <div className="flex items-center justify-center h-screen">
            <h1 className="text-2xl font-bold">404 - Página não encontrada</h1>
          </div>
        </Route>
      </Switch>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <ProtectedRoutes />
    </AuthProvider>
  );
}

