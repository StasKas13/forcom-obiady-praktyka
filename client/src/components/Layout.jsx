import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AppBar, Badge, Box, Chip, Divider, Drawer, IconButton, List, ListItemButton, ListItemIcon, ListItemText,
  ListSubheader, Toolbar, Tooltip, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import LogoutIcon from '@mui/icons-material/Logout';
import RestaurantIcon from '@mui/icons-material/Restaurant';
import KeyIcon from '@mui/icons-material/Key';
import GroupsIcon from '@mui/icons-material/Groups';
import VolunteerActivismIcon from '@mui/icons-material/VolunteerActivism';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import ApartmentIcon from '@mui/icons-material/Apartment';
import ContentPasteIcon from '@mui/icons-material/ContentPaste';
import MenuBookIcon from '@mui/icons-material/MenuBook';
import StorefrontIcon from '@mui/icons-material/Storefront';
import PeopleIcon from '@mui/icons-material/People';
import { useAuth } from '../auth.jsx';
import { GiveawayBanner, TAKEAWAY_PATH, useGiveaways } from '../giveaways.jsx';
import { ColorModeToggle } from '../colorMode.jsx';
import { ForcomLogo } from './ForcomLogo.jsx';

const DRAWER_WIDTH = 260;

const USER_NAV = [
  { to: '/', label: 'Zamów obiad', icon: <RestaurantIcon /> },
  { to: '/inni', label: 'Zamówienia innych', icon: <GroupsIcon /> },
  { to: TAKEAWAY_PATH, label: 'Obiady do wzięcia', icon: <VolunteerActivismIcon />, badge: 'takeaway' },
  { to: '/haslo', label: 'Zmień hasło', icon: <KeyIcon /> },
];

const ADMIN_NAV = [
  { to: '/admin/stan', label: 'Stan zamówień', icon: <FactCheckIcon /> },
  { to: '/admin/podsumowanie', label: 'Podsumowanie', icon: <ReceiptLongIcon /> },
  { to: '/admin/pietra', label: 'Na piętro', icon: <ApartmentIcon /> },
  { to: '/admin/menu-tygodniowe', label: 'Zmienne menu', icon: <ContentPasteIcon /> },
  { to: '/admin/menu-stale', label: 'Stałe menu', icon: <MenuBookIcon /> },
  { to: '/admin/dostawcy', label: 'Dostawcy', icon: <StorefrontIcon /> },
  { to: '/admin/uzytkownicy', label: 'Użytkownicy', icon: <PeopleIcon /> },
];

export default function Layout({ children }) {
  const { user, isAdmin, logout } = useAuth();
  const theme = useTheme();
  const desktop = useMediaQuery(theme.breakpoints.up('md'), { noSsr: true });
  const [mobileOpen, setMobileOpen] = useState(false);
  const { pathname } = useLocation();
  const { count: takeawayCount } = useGiveaways();

  const navList = (items) => items.map((item) => (
    <ListItemButton
      key={item.to}
      component={Link}
      to={item.to}
      selected={pathname === item.to}
      onClick={() => setMobileOpen(false)}
      sx={{ borderRadius: 2, mx: 1, '&.Mui-selected': { color: 'primary.main', '& .MuiListItemIcon-root': { color: 'primary.main' } } }}
    >
      <ListItemIcon sx={{ minWidth: 40 }}>
        {item.badge === 'takeaway'
          ? <Badge badgeContent={takeawayCount} color="success">{item.icon}</Badge>
          : item.icon}
      </ListItemIcon>
      <ListItemText primary={item.label} />
    </ListItemButton>
  ));

  const drawer = (
    <Box sx={{ pb: 2 }}>
      <Toolbar />
      <List subheader={<ListSubheader>Pracownik</ListSubheader>}>{navList(USER_NAV)}</List>
      {isAdmin && (
        <>
          <Divider sx={{ my: 1 }} />
          <List subheader={<ListSubheader>Administrator</ListSubheader>}>{navList(ADMIN_NAV)}</List>
        </>
      )}
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <AppBar position="fixed" className="no-print" sx={{ zIndex: (t) => t.zIndex.drawer + 1 }}>
        <Toolbar>
          {!desktop && (
            <IconButton color="inherit" edge="start" onClick={() => setMobileOpen(true)} sx={{ mr: 1 }} aria-label="menu">
              <Badge variant="dot" color="success" invisible={!takeawayCount}><MenuIcon /></Badge>
            </IconButton>
          )}
          {/* Na telefonie mniejsze logo, żeby zmieściły się piętro, suwak trybu i wylogowanie */}
          <Box sx={{ '& svg': { height: { xs: 13, sm: 18 }, width: 'auto' } }}>
            <ForcomLogo height={18} />
          </Box>
          <Typography
            variant="h6"
            sx={{
              ml: { xs: 0.75, sm: 1.25 }, mr: 1, fontSize: { xs: '1rem', sm: '1.1rem' }, color: '#2eb27d', flexGrow: 1,
              // najwęższe telefony: zostaje samo logo (napis ma zerową szerokość, ale dalej dopycha przyciski do prawej)
              '@media (max-width: 359px)': { fontSize: 0, mx: 0 },
            }}
          >
            Obiad
          </Typography>
          <Typography sx={{ display: { xs: 'none', sm: 'block' }, mr: 1.5 }}>
            {user.firstName} {user.lastName}
          </Typography>
          <Chip
            label={`Piętro ${user.floor}`}
            size="small"
            sx={{ bgcolor: 'rgba(255,255,255,0.18)', color: 'inherit', mr: { xs: 0.5, sm: 1 } }}
          />
          <ColorModeToggle />
          <Tooltip title="Wyloguj">
            <IconButton color="inherit" onClick={logout} aria-label="wyloguj">
              <LogoutIcon />
            </IconButton>
          </Tooltip>
        </Toolbar>
      </AppBar>

      <Box component="nav" className="no-print" sx={{ width: { md: DRAWER_WIDTH }, flexShrink: { md: 0 } }}>
        <Drawer
          variant={desktop ? 'permanent' : 'temporary'}
          open={desktop || mobileOpen}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{ '& .MuiDrawer-paper': { width: DRAWER_WIDTH, boxSizing: 'border-box', borderRight: 1, borderColor: 'divider' } }}
        >
          {drawer}
        </Drawer>
      </Box>

      <Box component="main" sx={{ flexGrow: 1, minWidth: 0, p: { xs: 2, sm: 3 } }}>
        <Toolbar className="no-print" />
        <GiveawayBanner />
        {children}
      </Box>
    </Box>
  );
}
