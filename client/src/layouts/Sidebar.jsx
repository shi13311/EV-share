import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Zap,
  LayoutDashboard,
  Compass,
  Calendar,
  Car,
  Bell,
  User,
  CalendarCheck,
  Star,
  Users,
  CreditCard,
  MessageSquare,
  History,
  LogOut,
  ChevronLeft,
  ChevronRight,
  X
} from 'lucide-react';
import { APP_NAME } from '../utils/constants';
import { useAuth } from '../context';

export const Sidebar = ({ isCollapsed, onToggleCollapse, isMobileOpen, onCloseMobile }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const role = user?.role || 'driver';

  // Navigation configurations by role
  const driverNav = [
    { to: '/driver/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/driver/chargers', label: 'Find Chargers', icon: Compass },
    { to: '/driver/bookings', label: 'My Bookings', icon: Calendar },
    { to: '/driver/vehicles', label: 'My Vehicles', icon: Car },
    { to: '/notifications', label: 'Notifications', icon: Bell },
    { to: '/driver/profile', label: 'Profile', icon: User }
  ];

  const hostNav = [
    { to: '/host/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/host/chargers', label: 'My Chargers', icon: Zap },
    { to: '/host/bookings', label: 'Reservations', icon: CalendarCheck },
    { to: '/host/reviews', label: 'Reviews', icon: Star },
    { to: '/notifications', label: 'Notifications', icon: Bell },
    { to: '/host/profile', label: 'Profile', icon: User }
  ];

  const adminNav = [
    { to: '/admin/dashboard?tab=overview', tab: 'overview', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/admin/dashboard?tab=users', tab: 'users', label: 'Users', icon: Users },
    { to: '/admin/dashboard?tab=chargers', tab: 'chargers', label: 'Chargers', icon: Zap },
    { to: '/admin/dashboard?tab=bookings', tab: 'bookings', label: 'Bookings', icon: Calendar },
    { to: '/admin/dashboard?tab=payments', tab: 'payments', label: 'Payments', icon: CreditCard },
    { to: '/admin/dashboard?tab=reviews', tab: 'reviews', label: 'Reviews & Reports', icon: MessageSquare },
    { to: '/admin/dashboard?tab=audit', tab: 'audit', label: 'Audit Logs', icon: History },
    { to: '/notifications', label: 'Notifications', icon: Bell }
  ];

  const navItems = role === 'admin' ? adminNav : role === 'host' ? hostNav : driverNav;

  const isItemActive = (item) => {
    if (role === 'admin' && item.tab) {
      if (location.pathname === '/admin/dashboard') {
        const currentTab = new URLSearchParams(location.search).get('tab') || 'overview';
        return currentTab === item.tab;
      }
      return false;
    }

    if (item.to === '/notifications') {
      return location.pathname === '/notifications';
    }

    if (item.to === `/${role}/dashboard`) {
      return location.pathname === `/${role}/dashboard`;
    }

    return location.pathname.startsWith(item.to);
  };

  const getDashboardHome = () => {
    if (role === 'admin') return '/admin/dashboard';
    if (role === 'host') return '/host/dashboard';
    return '/driver/dashboard';
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          className="app-sidebar-backdrop"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`app-sidebar ${isCollapsed ? 'collapsed' : ''} ${isMobileOpen ? 'mobile-open' : ''}`}
        aria-label="Sidebar Navigation"
      >
        {/* Brand Header */}
        <div className="sidebar-brand-wrapper">
          <Link to={getDashboardHome()} className="sidebar-brand" onClick={onCloseMobile}>
            <div className="brand-logo-badge">
              <Zap size={20} className="brand-icon" />
            </div>
            {!isCollapsed && (
              <div className="brand-text">
                <span className="brand-title">{APP_NAME}</span>
                <span className="brand-subtitle">
                  {role.toUpperCase()} PORTAL
                </span>
              </div>
            )}
          </Link>

          {/* Mobile Close Button */}
          <button
            type="button"
            className="sidebar-mobile-close-btn"
            onClick={onCloseMobile}
            aria-label="Close sidebar"
          >
            <X size={18} />
          </button>
        </div>

        {/* Navigation Items */}
        <nav className="sidebar-nav">
          <ul className="sidebar-nav-list">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isItemActive(item);

              return (
                <li key={item.to} className="sidebar-nav-item">
                  <Link
                    to={item.to}
                    className={`sidebar-nav-link ${active ? 'active' : ''}`}
                    onClick={onCloseMobile}
                    title={isCollapsed ? item.label : undefined}
                  >
                    <div className="sidebar-icon-wrap">
                      <Icon size={19} />
                    </div>
                    {!isCollapsed && (
                      <span className="sidebar-link-label">{item.label}</span>
                    )}
                    {active && <span className="sidebar-active-indicator" />}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* User Profile Card & Sign Out at Bottom */}
        <div className="sidebar-footer">
          <div className="sidebar-user-card">
            <div className="sidebar-avatar">
              {user?.name ? user.name.charAt(0).toUpperCase() : 'U'}
            </div>
            {!isCollapsed && (
              <div className="sidebar-user-info">
                <span className="sidebar-user-name" title={user?.name}>
                  {user?.name || 'User'}
                </span>
                <span className={`sidebar-role-tag role-${role}`}>
                  {role}
                </span>
              </div>
            )}
          </div>

          <div className="sidebar-footer-actions">
            <button
              type="button"
              className="sidebar-action-btn logout-action"
              onClick={handleLogout}
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut size={17} />
              {!isCollapsed && <span>Sign Out</span>}
            </button>

            {/* Desktop Collapse Toggle */}
            <button
              type="button"
              className="sidebar-collapse-toggle desktop-only"
              onClick={onToggleCollapse}
              title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
              aria-label={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            >
              {isCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
