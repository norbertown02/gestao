import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './lib/useAuth'
import Sidebar from './components/Sidebar'
import MobileNav from './components/MobileNav'
import SplashScreen from './components/SplashScreen'
import Login from './screens/Login'
import DashboardFiltrado from './screens/DashboardFiltrado'
import VendasFiltradasV2 from './screens/VendasFiltradasV2'
import Visitas from './screens/Visitas'
import Checklists from './screens/Checklists'
import Carteira from './screens/Carteira'
import InteligenciaClientes from './screens/InteligenciaClientes'
import Vendedores from './screens/Vendedores'
import EstruturaComercialPage from './screens/EstruturaComercialPage'
import Produtos from './screens/Produtos'
import Regioes from './screens/Regioes'
import Config from './screens/Config'
import Pipeline from './screens/Pipeline'
import Cotacoes from './screens/Cotacoes'
import CommercialFollowups from './screens/CommercialFollowups'
import DashboardTime from './screens/DashboardTime'
import Metas from './screens/Metas'
import BudgetGestao from './screens/BudgetGestao'
import Estoque from './screens/Estoque'
import Fechamentos from './screens/Fechamentos'
import Financeiro from './screens/Financeiro'
import DRE from './screens/DRE'
import ImportarFechamento from './screens/ImportarFechamento'
import AuditoriaFinanceira from './screens/AuditoriaFinanceira'
import TabelaPrecos from './screens/TabelaPrecos'
import RotasEntrega from './screens/RotasEntrega'

function routeKey(pathname) {
  const clean = String(pathname || '').replace(/^\/+|\/+$/g, '')
  return clean ? clean.replaceAll('/', '-') : 'dashboard'
}

function AppContent() {
  const { user, loading, showSplash } = useAuth()
  const location = useLocation()
  if (loading || showSplash) return <SplashScreen />
  if (!user) return <Login />
  return (
    <div className="layout">
      <Sidebar />
      <div className={`main route-${routeKey(location.pathname)}`}>
        <Routes>
          <Route path="/" element={<DashboardFiltrado />} />
          <Route path="/vendas" element={<VendasFiltradasV2 />} />
          <Route path="/rotas-entrega" element={<RotasEntrega />} />
          <Route path="/visitas" element={<Visitas />} />
          <Route path="/checklists" element={<Checklists />} />
          <Route path="/carteira" element={<Navigate to="/clientes-inteligencia" replace />} />
          <Route path="/clientes-inteligencia" element={<InteligenciaClientes />} />
          <Route path="/vendedores" element={<Vendedores />} />
          <Route path="/estrutura-comercial" element={["admin","gestor"].includes(user?.role) ? <EstruturaComercialPage /> : <Navigate to="/" replace />} />
          <Route path="/produtos" element={<Produtos />} />
          <Route path="/estoque" element={<Estoque />} />
          <Route path="/financeiro" element={<Financeiro />} />
          <Route path="/tabela-precos" element={['gestor','gestor_financeiro'].includes(user?.role) ? <TabelaPrecos /> : <Navigate to="/" replace />} />
          <Route path="/dre" element={<DRE />} />
          <Route path="/financeiro/importar" element={<ImportarFechamento />} />
          <Route path="/financeiro/auditoria" element={<AuditoriaFinanceira />} />
          <Route path="/regioes" element={<Regioes />} />
          <Route path="/pipeline" element={<Pipeline />} />
          <Route path="/time" element={<DashboardTime />} />
          <Route path="/metas" element={<Navigate to="/vendedores?metas=cadastro" replace />} />
          <Route path="/budget" element={["admin","gestor","gestor_comercial"].includes(user?.role) ? <BudgetGestao /> : <Navigate to="/" replace />} />
          <Route path="/relatorio" element={<Navigate to="/" replace />} />
          <Route path="/fechamentos" element={<Fechamentos />} />
          <Route path="/cotacoes" element={<Cotacoes />} />
          <Route path="/acompanhamento-comercial" element={['admin','gestor','gestor_comercial'].includes(user?.profile?.role) && user?.profile?.active === true ? <CommercialFollowups /> : <Navigate to="/" replace />} />
          <Route path="/config" element={<Config />} />
        </Routes>
      </div>
      <MobileNav />
    </div>
  )
}

const basename = window.location.pathname.indexOf('/gestao') === 0 ? '/gestao' : '/'

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter basename={basename}>
        <AppContent />
      </BrowserRouter>
    </AuthProvider>
  )
}
