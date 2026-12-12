import { useState } from 'react';
import { Bell, Menu, Plus, Search, User } from 'lucide-react';
import type { InvestigationSummary, PageId } from '../../types/recall';

interface TopBarProps {
  investigations: InvestigationSummary[];
  activeInvestigationId: string | null;
  onSelectInvestigation: (id: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenMobileNav: () => void;
  onOpenNewInvestigation: () => void;
  onNavigate: (page: PageId) => void;
  backendHealthy: boolean;
  notifications: Array<{ id: string; text: string; targetPage: PageId }>;
}

export function TopBar({
  investigations,
  activeInvestigationId,
  onSelectInvestigation,
  searchQuery,
  onSearchChange,
  onOpenMobileNav,
  onOpenNewInvestigation,
  onNavigate,
  backendHealthy,
  notifications,
}: TopBarProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  return (
    <header className="h-16 border-b border-slate-800/80 bg-[#0B1120] px-4 lg:px-6 flex items-center justify-between gap-4 shrink-0 no-print">
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 rounded-md border border-slate-800 text-slate-300 hover:bg-slate-800 cursor-pointer shrink-0"
        >
          <Menu className="w-4 h-4" />
        </button>

        <div className="relative max-w-xs w-full hidden sm:block">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="Search products, batches, SKUs, or warehouses"
            placeholder="Search products, batches, SKUs..."
            className="w-full h-9 pl-9 pr-3 rounded-md border border-slate-800 bg-[#080D1A] text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2 min-w-0 flex-1">
          <label htmlFor="investigation-selector" className="sr-only">
            Active investigation
          </label>
          <select
            id="investigation-selector"
            value={activeInvestigationId ?? ''}
            onChange={(e) => onSelectInvestigation(e.target.value)}
            className="h-9 w-full max-w-[140px] sm:max-w-[260px] rounded-md border border-slate-800 bg-[#080D1A] px-2.5 sm:px-3 text-xs sm:text-sm text-slate-200 focus:border-cyan-500 focus:outline-none truncate"
          >
            {investigations.length === 0 ? (
              <option value="">No active investigation</option>
            ) : (
              investigations.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.title}
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <span
          className="hidden md:inline-flex items-center text-xs text-slate-400 whitespace-nowrap px-2"
          title="Backend API & SQLite persistence status"
        >
          {backendHealthy ? 'Database Synced' : 'Connecting...'}
        </span>

        <button
          type="button"
          onClick={onOpenNewInvestigation}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Start New Investigation</span>
          <span className="sm:hidden">New</span>
        </button>

        <div className="relative">
          <button
            type="button"
            aria-label={`Notifications (${notifications.length} pending)`}
            onClick={() => {
              setNotifOpen((o) => !o);
              setProfileOpen(false);
            }}
            className="relative p-2 rounded-md border border-slate-800 bg-[#080D1A] text-slate-300 hover:text-slate-100 hover:bg-slate-800 cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {notifications.length > 0 && (
              <span className="absolute -top-1 -right-1 px-1 min-w-[16px] h-4 rounded bg-amber-500 text-[10px] font-mono font-semibold text-slate-950 flex items-center justify-center">
                {notifications.length}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 rounded-lg border border-slate-800 bg-[#0F172A] shadow-xl z-40 p-3">
              <div className="text-xs font-semibold text-slate-200 pb-2 border-b border-slate-800">
                Pending Investigation Alerts
              </div>
              {notifications.length === 0 ? (
                <p className="py-4 text-xs text-slate-400 text-center">
                  No pending review alerts for this investigation.
                </p>
              ) : (
                <ul className="mt-2 space-y-1.5 max-h-60 overflow-y-auto">
                  {notifications.map((n) => (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          onNavigate(n.targetPage);
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-md text-xs text-slate-300 hover:bg-slate-800/70 transition-colors cursor-pointer"
                      >
                        {n.text}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            aria-label="Investigator profile"
            onClick={() => {
              setProfileOpen((o) => !o);
              setNotifOpen(false);
            }}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-md border border-slate-800 bg-[#080D1A] text-xs text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            <User className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden md:inline whitespace-nowrap">Compliance Lead</span>
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-60 rounded-lg border border-slate-800 bg-[#0F172A] shadow-xl z-40 p-3 text-xs">
              <div className="font-semibold text-slate-100">Lead Compliance Investigator</div>
              <div className="text-slate-400 mt-0.5">Recall Response & QA Team</div>
              <div className="mt-3 pt-2 border-t border-slate-800 flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onNavigate('evidence-ledger');
                  }}
                  className="text-left px-2 py-1.5 rounded text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  Evidence &amp; Audit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onNavigate('settings');
                  }}
                  className="text-left px-2 py-1.5 rounded text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  Matching Engine Settings
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
