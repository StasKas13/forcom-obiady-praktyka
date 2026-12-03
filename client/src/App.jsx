import { Navigate, Route, Routes } from 'react-router-dom';
import { Box, CircularProgress } from '@mui/material';
import { useAuth } from './auth.jsx';
import Layout from './components/Layout.jsx';
import { GiveawayProvider } from './giveaways.jsx';
import LoginPage from './pages/LoginPage.jsx';
import OrderPage from './pages/OrderPage.jsx';
import ChangePasswordPage from './pages/ChangePasswordPage.jsx';
import OthersOrdersPage from './pages/OthersOrdersPage.jsx';
import TakeawayPage from './pages/TakeawayPage.jsx';
import UsersPage from './pages/admin/UsersPage.jsx';
import SuppliersPage from './pages/admin/SuppliersPage.jsx';
import FixedMenuPage from './pages/admin/FixedMenuPage.jsx';
import WeeklyMenuPage from './pages/admin/WeeklyMenuPage.jsx';
import OrderStatusPage from './pages/admin/OrderStatusPage.jsx';
import SummaryPage from './pages/admin/SummaryPage.jsx';
import FloorsPage from './pages/admin/FloorsPage.jsx';

export default function App() {
  const { user, isAdmin } = useAuth();

  if (user === undefined) {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}>
        <CircularProgress />
      </Box>
    );
  }
  if (!user) return <LoginPage />;

  return (
    <GiveawayProvider>
    <Layout>
      <Routes>
        <Route path="/" element={<OrderPage />} />
        <Route path="/inni" element={<OthersOrdersPage />} />
        <Route path="/do-wziecia" element={<TakeawayPage />} />
        <Route path="/haslo" element={<ChangePasswordPage />} />
        {isAdmin && (
          <>
            <Route path="/admin/stan" element={<OrderStatusPage />} />
            <Route path="/admin/podsumowanie" element={<SummaryPage />} />
            <Route path="/admin/pietra" element={<FloorsPage />} />
            <Route path="/admin/menu-tygodniowe" element={<WeeklyMenuPage />} />
            <Route path="/admin/menu-stale" element={<FixedMenuPage />} />
            <Route path="/admin/dostawcy" element={<SuppliersPage />} />
            <Route path="/admin/uzytkownicy" element={<UsersPage />} />
          </>
        )}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
    </GiveawayProvider>
  );
}
