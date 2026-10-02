import React from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  LayoutDashboard,
  Table,
  CheckCircle,
  Bell,
  HelpCircle,
  User,
  Users,
  BookOpen,
  Calendar,
  Layers,
  UserPlus,
  RefreshCw,
  FileSpreadsheet,
  FileCheck,
  ShieldCheck,
  Settings,
  Activity,
} from 'lucide-react';

interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen = false, onClose }) => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'SUPER ADMIN';

  const facultyNavItems = [
    { label: 'Overview', to: '/faculty', icon: LayoutDashboard },
    { label: 'Live Subject Sheet', to: '/faculty/sheet', icon: Table, isLive: true },
    { label: 'My Allocations', to: '/faculty/my-allocation', icon: CheckCircle },
    { label: 'Notifications', to: '/faculty/notifications', icon: Bell },
    { label: 'Help & Support', to: '/faculty/support', icon: HelpCircle },
    { label: 'My Profile', to: '/faculty/profile', icon: User },
  ];

  const adminNavItems = [
    { label: 'Dashboard Overview', to: '/admin', icon: LayoutDashboard },
    { label: 'Live Monitor', to: '/admin/monitor', icon: Activity, isLive: true },
    { label: 'Live Subject Sheet', to: '/admin/sheet', icon: Table },
    { label: 'Faculty Management', to: '/admin/faculty', icon: Users },
    { label: 'Subject Management', to: '/admin/subjects', icon: BookOpen },
    { label: 'Allocation Window', to: '/admin/window', icon: Calendar },
    { label: 'Unallocated Subjects', to: '/admin/unallocated', icon: Layers },
    { label: 'Manual Allocation', to: '/admin/manual', icon: UserPlus },
    { label: 'Reassignment', to: '/admin/reassignment', icon: RefreshCw },
    { label: 'Final Allocation', to: '/admin/final', icon: FileCheck },
    { label: 'Excel Import / Export', to: '/admin/excel', icon: FileSpreadsheet },
    { label: 'Support Tickets', to: '/admin/tickets', icon: HelpCircle },
    { label: 'Audit Logs', to: '/admin/audit', icon: ShieldCheck },
    { label: 'System Settings', to: '/admin/settings', icon: Settings },
  ];

  const items = isAdmin ? adminNavItems : facultyNavItems;

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-40 bg-stone-900/40 lg:hidden backdrop-blur-xs transition-opacity"
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`fixed lg:sticky top-16 z-40 h-[calc(100vh-4rem)] w-64 bg-[#FAFAF9] border-r border-[#E5E5E5] transition-transform duration-200 ease-out flex flex-col justify-between ${
          isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="py-4 px-3 overflow-y-auto flex-1">
          <div className="px-3 mb-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#737373]">
              {isAdmin ? 'Super Admin Portal' : 'Faculty Navigation'}
            </span>
          </div>

          <nav className="space-y-1">
            {items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/faculty' || item.to === '/admin'}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `flex items-center justify-between px-3 py-2 text-xs font-medium rounded-xs transition-colors focus-ring ${
                      isActive
                        ? 'bg-gbu-maroon text-white font-semibold shadow-xs'
                        : 'text-[#404040] hover:bg-[#E7E5E4] hover:text-[#1A1A1A]'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <div className="flex items-center gap-2.5">
                        <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-[#737373]'}`} />
                        <span>{item.label}</span>
                      </div>
                      {item.isLive && (
                        <span
                          className={`w-2 h-2 rounded-full ${
                            isActive ? 'bg-white' : 'bg-emerald-600 animate-pulse'
                          }`}
                        />
                      )}
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Institutional Footer Tag */}
        <div className="p-3 border-t border-[#E5E5E5] bg-white">
          <div className="text-[11px] text-[#737373] text-center">
            School of ICT &bull; GBU &copy; 2026
          </div>
        </div>
      </aside>
    </>
  );
};
