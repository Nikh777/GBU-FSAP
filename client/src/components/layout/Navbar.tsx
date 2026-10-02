import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useSocketContext } from '../../context/SocketContext';
import { apiClient } from '../../api/client';
import { LiveDot } from '../common/LiveDot';
import { Menu, X, LogOut, Bell, Shield, User as UserIcon } from 'lucide-react';
import gbuLogo from '../../assets/images/01-gbu-logo.png';

export const Navbar: React.FC<{ onToggleSidebar?: () => void }> = ({ onToggleSidebar }) => {
  const { user, logout } = useAuth();
  const { isConnected } = useSocketContext();
  const navigate = useNavigate();

  const [windowInfo, setWindowInfo] = useState<{
    status: string;
    remainingSeconds: number;
    title: string;
  } | null>(null);

  const [unreadNotifications, setUnreadNotifications] = useState(0);

  useEffect(() => {
    const fetchWindowStatus = async () => {
      try {
        const res = await apiClient.get('/window/active');
        if (res.data.success) {
          setWindowInfo({
            status: res.data.window?.status || 'CLOSED',
            remainingSeconds: res.data.remainingSeconds || 0,
            title: res.data.window?.title || '',
          });
        }
      } catch {
        // quiet ignore
      }
    };

    fetchWindowStatus();
    const interval = setInterval(fetchWindowStatus, 15000);
    return () => clearInterval(interval);
  }, []);

  // Format remaining seconds into HH:MM:SS
  const formatTimer = (totalSeconds: number) => {
    if (totalSeconds <= 0) return '00:00:00';
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-[#E5E5E5] shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Left: Mobile Toggle + GBU Identity */}
          <div className="flex items-center gap-3 sm:gap-4">
            {onToggleSidebar && (
              <button
                type="button"
                onClick={onToggleSidebar}
                aria-label="Toggle Navigation Menu"
                className="lg:hidden p-1.5 rounded-xs text-[#525252] hover:text-[#1A1A1A] hover:bg-[#F5F5F4] focus-ring"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}

            <Link to="/" className="flex items-center gap-3 group focus-ring rounded-xs">
              <img
                src={gbuLogo}
                alt="Gautam Buddha University Seal"
                className="w-10 h-10 object-contain rounded-full shadow-xs"
              />
              <div className="hidden sm:block">
                <span className="block text-xs font-semibold tracking-wider text-gbu-maroon uppercase">
                  Gautam Buddha University
                </span>
                <span className="block text-sm font-bold text-[#1A1A1A] group-hover:text-gbu-maroon transition-colors">
                  Smart Faculty Subject Allocation Portal
                </span>
              </div>
              <div className="sm:hidden">
                <span className="block text-sm font-bold text-[#1A1A1A]">GBU-FSAP</span>
              </div>
            </Link>
          </div>

          {/* Center / Right: Window Status Pill & Live Dot */}
          <div className="flex items-center gap-3 sm:gap-4">
            {/* Real-time Socket Live Dot */}
            <div className="hidden md:flex items-center">
              <LiveDot isLive={isConnected} label={isConnected ? 'Live' : 'Offline'} />
            </div>

            {/* Allocation Window Status Pill */}
            {windowInfo && (
              <div className="hidden lg:flex items-center gap-2 px-3 py-1 bg-[#F5F5F4] border border-[#E7E5E4] rounded-xs text-xs font-medium">
                <span className="text-[#525252]">Window:</span>
                <span
                  className={`font-semibold ${
                    windowInfo.status === 'OPEN'
                      ? 'text-emerald-700'
                      : windowInfo.status === 'CLOSING_SOON'
                      ? 'text-amber-700'
                      : windowInfo.status === 'FINALIZED'
                      ? 'text-blue-700'
                      : 'text-stone-700'
                  }`}
                >
                  {windowInfo.status}
                </span>
                {windowInfo.status === 'OPEN' && windowInfo.remainingSeconds > 0 && (
                  <span className="font-mono text-gbu-maroon font-bold ml-1">
                    {formatTimer(windowInfo.remainingSeconds)}
                  </span>
                )}
              </div>
            )}

            {/* User Profile / Logout */}
            {user ? (
              <div className="flex items-center gap-3">
                <div className="hidden sm:flex flex-col text-right">
                  <span className="text-xs font-semibold text-[#1A1A1A]">{user.name}</span>
                  <span className="text-[11px] text-[#737373]">{user.role}</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <span
                    className={`inline-flex items-center justify-center w-8 h-8 rounded-full text-xs font-bold ${
                      user.role === 'SUPER ADMIN'
                        ? 'bg-gbu-maroon-100 text-gbu-maroon border border-gbu-maroon-300'
                        : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    }`}
                  >
                    {user.name.charAt(0)}
                  </span>

                  <button
                    type="button"
                    onClick={handleLogout}
                    aria-label="Logout"
                    title="Logout"
                    className="p-1.5 rounded-xs text-[#525252] hover:text-rose-700 hover:bg-[#F5F5F4] focus-ring transition-colors ml-1"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/register"
                  className="hidden sm:inline-flex px-3 py-1.5 text-xs font-semibold text-gbu-maroon hover:text-gbu-maroon-900 hover:bg-rose-50/50 border border-gbu-maroon/30 rounded-xs transition-colors"
                >
                  Register as Faculty
                </Link>
                <Link
                  to="/login"
                  className="px-3.5 py-1.5 text-xs font-semibold bg-gbu-maroon text-white hover:bg-gbu-maroon-800 rounded-xs transition-colors shadow-xs"
                >
                  Sign In
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
