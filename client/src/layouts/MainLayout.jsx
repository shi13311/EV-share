import React, { useState } from 'react';
import { Outlet, useLocation, useNavigate, Link } from 'react-router-dom';
import { Menu, LogOut, User as UserIcon } from 'lucide-react';
import Navbar from './Navbar';
import Footer from './Footer';
import Sidebar from './Sidebar';
import NotificationBell from '../components/notification/NotificationBell';
import { useAuth } from '../context';

/**
 * Determines page title and description based on pathname, search params, and role
 */
const getPageInfo = (pathname, search, role) => {
  if (pathname === '/driver/dashboard') return { title: 'Driver Dashboard', subtitle: 'Overview, vehicles & quick charging' };
  if (pathname === '/driver/chargers') return { title: 'Find Chargers', subtitle: 'Search nearby verified EV stations' };
  if (pathname.startsWith('/driver/chargers/')) return { title: 'Station Details', subtitle: 'View station specs, pricing & reserve slot' };
  if (pathname === '/driver/bookings') return { title: 'My Bookings', subtitle: 'Manage your charging reservations' };
  if (pathname.startsWith('/driver/bookings/')) return { title: 'Booking Details', subtitle: 'Reservation breakdown & status' };
  if (pathname === '/driver/vehicles') return { title: 'My Vehicles', subtitle: 'Manage electric vehicles & connectors' };
  if (pathname === '/driver/vehicles/new') return { title: 'Register Vehicle', subtitle: 'Add a new EV to your profile' };
  if (pathname.includes('/edit') && pathname.includes('vehicles')) return { title: 'Edit Vehicle', subtitle: 'Update EV specifications' };
  if (pathname === '/driver/profile') return { title: 'Driver Profile', subtitle: 'Personal info & account credentials' };

  if (pathname === '/host/dashboard') return { title: 'Host Dashboard', subtitle: 'Charger listings & reservations overview' };
  if (pathname === '/host/chargers') return { title: 'My Chargers', subtitle: 'Manage station listings & status' };
  if (pathname === '/host/chargers/new') return { title: 'List New Charger', subtitle: 'Register an EV charging station' };
  if (pathname.includes('/availability')) return { title: 'Manage Availability', subtitle: 'Set weekly schedule & custom slots' };
  if (pathname.startsWith('/host/chargers/')) return { title: 'Charger Details', subtitle: 'Station information & statistics' };
  if (pathname === '/host/bookings') return { title: 'Reservations', subtitle: 'Track and manage driver bookings' };
  if (pathname.startsWith('/host/bookings/')) return { title: 'Reservation Details', subtitle: 'Booking details & schedule' };
  if (pathname === '/host/reviews') return { title: 'Reviews & Feedback', subtitle: 'Driver ratings and comments' };
  if (pathname === '/host/profile') return { title: 'Host Profile', subtitle: 'Host account & location info' };

  if (pathname === '/admin/dashboard') {
    const tab = new URLSearchParams(search).get('tab') || 'overview';
    const tabTitles = {
      overview: { title: 'Administrator Overview', subtitle: 'Platform KPIs, metrics & pending verifications' },
      users: { title: 'User Management', subtitle: 'Driver & Host accounts, roles & status' },
      chargers: { title: 'Charger Verifications', subtitle: 'Review and approve host charging stations' },
      bookings: { title: 'Booking Management', subtitle: 'Platform-wide reservations & cancellations' },
      payments: { title: 'Payments & Refunds', subtitle: 'Financial audit & transaction disputes' },
      reviews: { title: 'Reviews & Moderation', subtitle: 'Driver feedback & content moderation' },
      audit: { title: 'Security Audit Logs', subtitle: 'System events & administrative actions' },
      broadcast: { title: 'Broadcast Center', subtitle: 'Dispatch announcements to drivers & hosts' }
    };
    return tabTitles[tab] || { title: 'Administrator Portal', subtitle: 'Platform management center' };
  }

  if (pathname === '/notifications') return { title: 'Notifications', subtitle: 'Recent alerts & status updates' };

  return { title: 'EV-Share', subtitle: 'P2P EV Charging Platform' };
};

export const MainLayout = () => {
  const { user, isAuthenticated, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  // If not authenticated, render public layout
  if (!isAuthenticated) {
    const AUTH_ROUTES = ['/login', '/register', '/forgot-password', '/reset-password'];
    const isAuthPage = AUTH_ROUTES.includes(location.pathname);

    return (
      <div className={`app-shell ${isAuthPage ? 'login-shell' : ''}`}>
        {!isAuthPage && <Navbar />}
        <main className={`main-content ${isAuthPage ? 'login-main-content' : ''}`}>
          <Outlet />
        </main>
        <Footer />
      </div>
    );
  }

  const role = user?.role || 'driver';
  const pageInfo = getPageInfo(location.pathname, location.search, role);

  return (
    <div className="app-authenticated-shell">
      {/* Role-based Collapsible Sidebar */}
      <Sidebar
        isCollapsed={isCollapsed}
        onToggleCollapse={() => setIsCollapsed((prev) => !prev)}
        isMobileOpen={isMobileOpen}
        onCloseMobile={() => setIsMobileOpen(false)}
      />

      <div className={`app-content-wrapper ${isCollapsed ? 'sidebar-collapsed' : ''}`}>
        {/* Top Header Bar */}
        <header className="app-topbar">
          <div className="app-topbar-left">
            <button
              type="button"
              className="topbar-menu-btn"
              onClick={() => setIsMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={20} />
            </button>
            <div className="topbar-title-block">
              <h1 className="topbar-page-title">{pageInfo.title}</h1>
              <p className="topbar-page-subtitle">{pageInfo.subtitle}</p>
            </div>
          </div>

          <div className="app-topbar-right">
            <NotificationBell />
            <Link
              to={role === 'host' ? '/host/profile' : role === 'admin' ? '/admin/dashboard' : '/driver/profile'}
              className="topbar-user-pill"
              title="View Profile"
            >
              <div className="topbar-user-avatar">
                {user?.name ? user.name.charAt(0).toUpperCase() : <UserIcon size={14} />}
              </div>
              <div className="topbar-user-meta">
                <span className="topbar-user-name">{user?.name}</span>
                <span className={`topbar-role-badge role-${role}`}>{role}</span>
              </div>
            </Link>
            <button
              type="button"
              className="topbar-logout-btn"
              onClick={handleLogout}
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut size={16} />
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="app-main-content">
          <Outlet />
        </main>

        {/* Minimal Footer */}
        <footer className="app-minimal-footer">
          <span>&copy; {new Date().getFullYear()} EV-Share. Clean, Reliable Peer-to-Peer EV Charging.</span>
        </footer>
      </div>
    </div>
  );
};

export default MainLayout;
