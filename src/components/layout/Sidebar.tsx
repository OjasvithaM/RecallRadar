import {
  Activity,
  BarChart3,
  BookOpenCheck,
  ClipboardCheck,
  Dna,
  FileSearch,
  FlaskConical,
  LayoutDashboard,
  Network,
  Radar,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { PageId } from '../../types/recall';

const NAV_ITEMS: Array<{ id: PageId; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'recall-intelligence', label: 'Recall Intelligence', icon: FileSearch },
  { id: 'recall-dna', label: 'Recall DNA', icon: Dna },
  { id: 'identity-verification', label: 'Identity Verification', icon: ShieldCheck },
  { id: 'impact-explorer', label: 'Impact Explorer', icon: Network },
  { id: 'impact-analytics', label: 'Impact Analytics', icon: BarChart3 },
  { id: 'simulation-lab', label: 'Simulation Lab', icon: FlaskConical },
  { id: 'action-centre', label: 'Action Centre', icon: ClipboardCheck },
  { id: 'evidence-ledger', label: 'Evidence & Audit', icon: BookOpenCheck },
  { id: 'readiness-intelligence', label: 'Readiness Intelligence', icon: Activity },
  { id: 'settings', label: 'Settings', icon: Settings },
];

interface SidebarProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  pendingCount?: number;
}

export function Sidebar({
  activePage,
  onNavigate,
  mobileOpen,
  onCloseMobile,
  pendingCount = 0,
}: SidebarProps) {
  const navContent = (
    <div className="flex h-full flex-col bg-[#0B1120] border-r border-slate-800/80 w-64">
      <div className="flex items-center justify-between px-5 h-16 border-b border-slate-800/80 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-cyan-500/15 border border-cyan-500/30 text-cyan-400">
            <Radar className="w-4 h-4" />
          </div>
          <span className="font-display text-base font-semibold tracking-tight text-slate-100 whitespace-nowrap">
            RecallRadar AI
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-md text-slate-400 hover:text-slate-200 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main Navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-md text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-cyan-500/12 text-cyan-300 border border-cyan-500/25'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-cyan-400' : 'text-slate-500'}`} />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'identity-verification' && pendingCount > 0 && (
                <span className="font-mono tabular-nums text-xs text-amber-400 shrink-0">
                  {pendingCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="px-4 py-3 border-t border-slate-800/80 text-xs text-slate-500">
        Detect Faster · Trace Smarter
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0">{navContent}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/75"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full">{navContent}</aside>
        </div>
      )}
    </>
  );
}
