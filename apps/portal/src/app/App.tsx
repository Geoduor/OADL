import { Navigate, Route, Routes } from 'react-router';
import { Layout } from '../components/Layout.js';
import { AgentCashPage } from '../routes/agent/AgentCashPage.js';
import { AgentHistoryPage } from '../routes/agent/AgentHistoryPage.js';
import { AgentHomePage } from '../routes/agent/AgentHomePage.js';
import { AgentOrderPage } from '../routes/agent/AgentOrderPage.js';
import { AgentOrdersPage } from '../routes/agent/AgentOrdersPage.js';
import { AgentStockPage } from '../routes/agent/AgentStockPage.js';
import { LoginPage } from '../routes/LoginPage.js';
import { RegisterPage } from '../routes/RegisterPage.js';
import { NotificationsPage } from '../routes/NotificationsPage.js';
import { AgentReportPage } from '../routes/manager/AgentReportPage.js';
import { AgentsPage } from '../routes/manager/AgentsPage.js';
import { CashPage } from '../routes/manager/CashPage.js';
import { CreateOrderPage } from '../routes/manager/CreateOrderPage.js';
import { PaymentsPage } from '../routes/manager/PaymentsPage.js';
import { AdsPage } from '../routes/manager/AdsPage.js';
import { ProductsPage } from '../routes/manager/ProductsPage.js';
import { SyncPage } from '../routes/manager/SyncPage.js';
import { StockPage } from '../routes/manager/StockPage.js';
import { OrderDetailPage } from '../routes/manager/OrderDetailPage.js';
import { OrdersPage } from '../routes/manager/OrdersPage.js';
import { HomeRedirect, RequireAuth, RequireRole } from './guards.js';

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<Layout />}>
          <Route index element={<HomeRedirect />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route element={<RequireRole role="MANAGER" />}>
            <Route path="/manager/orders" element={<OrdersPage />} />
            <Route path="/manager/orders/new" element={<CreateOrderPage />} />
            <Route path="/manager/orders/:id" element={<OrderDetailPage />} />
            <Route path="/manager/agents" element={<AgentsPage />} />
            <Route
              path="/manager/agents/report"
              element={<AgentReportPage />}
            />
            <Route path="/manager/stock" element={<StockPage />} />
            <Route path="/manager/products" element={<ProductsPage />} />
            <Route path="/manager/payments" element={<PaymentsPage />} />
            <Route path="/manager/cash" element={<CashPage />} />
            <Route path="/manager/ads" element={<AdsPage />} />
            <Route path="/manager/sync" element={<SyncPage />} />
          </Route>
          <Route element={<RequireRole role="AGENT" />}>
            <Route path="/agent" element={<AgentHomePage />} />
            <Route path="/agent/orders" element={<AgentOrdersPage />} />
            <Route path="/agent/history" element={<AgentHistoryPage />} />
            <Route path="/agent/orders/:id" element={<AgentOrderPage />} />
            <Route path="/agent/stock" element={<AgentStockPage />} />
            <Route path="/agent/cash" element={<AgentCashPage />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
