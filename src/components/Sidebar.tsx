import { useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  History,
  Home,
  Info,
  MessageSquare,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Pin,
  PinOff,
  PlusCircle,
  Power,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import type { Conversation, VoiceEngineState } from '../types/vision';
import { formatVoiceEngineStateLabel } from '../engine/voice';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onTogglePin: (id: string) => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  onOpenSettings: () => void;
  onOpenAbout: () => void;
  onOpenChatWorkspace: () => void;
  chatWorkspaceActive: boolean;
  onGoHome: () => void;
  homeActive: boolean;
  voiceState: VoiceEngineState;
  isAwake: boolean;
  onToggleStandby: () => void;
  displayName: string;
  userEmail: string;
}

type ActiveSection = 'none' | 'search' | 'pinned' | 'history';

export function Sidebar({
  collapsed,
  onToggleCollapse,
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewChat,
  onTogglePin,
  onRenameConversation,
  onDeleteConversation,
  onOpenSettings,
  onOpenAbout,
  onOpenChatWorkspace,
  chatWorkspaceActive,
  onGoHome,
  homeActive,
  voiceState,
  isAwake,
  onToggleStandby,
  displayName,
  userEmail,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSection, setActiveSection] = useState<ActiveSection>('none');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');

  const { pinned, history, searchMatches } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = conversations.filter((c) => {
      if (!q) return true;
      if (c.title.toLowerCase().includes(q)) return true;
      return c.messages.some((m) => m.content.toLowerCase().includes(q));
    });
    return {
      pinned: conversations.filter((c) => c.pinned),
      history: conversations.filter((c) => !c.pinned),
      searchMatches: filtered,
    };
  }, [conversations, searchQuery]);

  const toggleSection = (section: ActiveSection) => {
    setActiveSection((cur) => (cur === section ? 'none' : section));
  };

  const startEdit = (c: Conversation) => {
    setEditingId(c.id);
    setEditTitle(c.title);
  };

  const commitEdit = () => {
    if (editingId && editTitle.trim()) {
      onRenameConversation(editingId, editTitle.trim());
    }
    setEditingId(null);
    setEditTitle('');
  };

  const renderChatItem = (conv: Conversation) => {
    const isActive = conv.id === activeConversationId;
    const isEditing = editingId === conv.id;

    return (
      <div
        key={conv.id}
        className={`group flex items-center gap-1 rounded-lg px-2 py-1.5 transition-colors ${
          isActive
            ? 'bg-blue-500/15 text-slate-100 border border-blue-400/20'
            : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200 border border-transparent'
        }`}
      >
        {isEditing ? (
          <form
            className="flex flex-1 items-center gap-1 min-w-0"
            onSubmit={(e) => {
              e.preventDefault();
              commitEdit();
            }}
          >
            <input
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              aria-label="Rename conversation"
              autoFocus
              className="min-w-0 flex-1 rounded bg-[#0c1324] px-1.5 py-0.5 text-xs text-slate-100 outline-none border border-blue-400/40"
            />
            <button
              type="submit"
              aria-label="Save conversation name"
              className="p-0.5 text-blue-400 hover:text-blue-300"
            >
              <Check className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Cancel rename"
              onClick={() => setEditingId(null)}
              className="p-0.5 text-slate-400 hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </form>
        ) : (
          <>
            <button
              type="button"
              onClick={() => onSelectConversation(conv.id)}
              className="flex-1 min-w-0 truncate text-left text-xs font-medium leading-tight focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-blue-400 rounded"
              title={conv.title}
            >
              {conv.title}
            </button>
            <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
              <button
                type="button"
                onClick={() => onTogglePin(conv.id)}
                aria-label={conv.pinned ? `Unpin ${conv.title}` : `Pin ${conv.title}`}
                className="rounded p-0.5 text-slate-400 hover:bg-slate-700/60 hover:text-blue-300"
              >
                {conv.pinned ? <PinOff className="h-3 w-3" /> : <Pin className="h-3 w-3" />}
              </button>
              <button
                type="button"
                onClick={() => startEdit(conv)}
                aria-label={`Rename ${conv.title}`}
                className="rounded p-0.5 text-slate-400 hover:bg-slate-700/60 hover:text-slate-100"
              >
                <Pencil className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => onDeleteConversation(conv.id)}
                aria-label={`Delete ${conv.title}`}
                className="rounded p-0.5 text-slate-400 hover:bg-red-500/20 hover:text-red-300"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <aside
      aria-label="Primary navigation"
      className={`relative flex h-full shrink-0 flex-col border-r border-slate-500/15 bg-[#040710] transition-[width] duration-200 ease-out ${
        collapsed ? 'w-[60px]' : 'w-[200px]'
      }`}
    >
      {/* Left sidebar edge slider handle */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-label={collapsed ? 'Slide open left sidebar' : 'Slide close left sidebar'}
        title={collapsed ? 'Expand left sidebar' : 'Collapse left sidebar'}
        className="group absolute -right-3 top-1/2 z-30 flex h-12 w-5 -translate-y-1/2 items-center justify-center rounded-r-lg border border-l-0 border-slate-500/25 bg-[#080e1c]/95 text-slate-400 shadow-md transition-colors hover:border-blue-400/50 hover:bg-[#0d1830] hover:text-blue-200"
      >
        {collapsed ? (
          <ChevronRight className="h-3.5 w-3.5" />
        ) : (
          <ChevronLeft className="h-3.5 w-3.5" />
        )}
      </button>
      {/* Subtle lower-left flowing sapphire wave accent clipped cleanly inside sidebar */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <svg
          viewBox="0 0 220 280"
          fill="none"
          className="sidebar-wave-alive absolute inset-x-0 bottom-14 w-full opacity-55"
        >
          <defs>
            <linearGradient id="sidebar-wave-grad" x1="0" y1="0" x2="220" y2="240" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#1d4ed8" stopOpacity="0.08" />
              <stop offset="45%" stopColor="#3b82f6" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#1e3a8a" stopOpacity="0.0" />
            </linearGradient>
          </defs>
          <path
            d="M-20 40 C 35 120, 120 75, 220 155 C 155 150, 75 180, -20 130 Z"
            fill="url(#sidebar-wave-grad)"
          />
          <path
            d="M-10 85 C 55 145, 130 105, 225 185"
            stroke="#60a5fa"
            strokeOpacity="0.28"
            strokeWidth="1"
          />
          <path
            d="M-10 112 C 60 175, 145 140, 225 220"
            stroke="#3b82f6"
            strokeOpacity="0.2"
            strokeWidth="0.9"
          />
          <path
            d="M-15 155 C 45 205, 130 190, 215 265"
            stroke="#2563eb"
            strokeOpacity="0.16"
            strokeWidth="0.8"
          />
        </svg>
      </div>

      {/* Brand header */}
      <div className="relative z-10 flex items-center justify-between px-4 pt-5 pb-4">
        {!collapsed ? (
          <div className="flex flex-col items-center flex-1 pr-2">
            <span className="font-display text-[22px] font-medium tracking-[0.16em] text-white leading-none">
              VISION
            </span>
          </div>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="mx-auto flex h-8 w-8 items-center justify-center rounded-lg font-display text-sm font-semibold text-white hover:bg-slate-800/70"
          >
            V
          </button>
        )}
        {!collapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            className="absolute right-2 top-3 rounded-md p-1 text-slate-400 hover:bg-slate-800/70 hover:text-white transition-colors"
          >
            <PanelLeftClose className="h-3.5 w-3.5" />
          </button>
        )}
        {collapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="sr-only"
          >
            <PanelLeftOpen className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Primary navigation list matching reference */}
      <nav className="relative z-10 flex flex-col gap-1 px-2.5">
        <button
          type="button"
          onClick={() => {
            onGoHome();
            setActiveSection('none');
          }}
          aria-label="Home screen"
          title="Home screen"
          className={`flex h-9 items-center gap-2.5 rounded-xl transition-colors whitespace-nowrap ${
            homeActive
              ? 'bg-blue-500/18 text-blue-100 border border-blue-400/25'
              : 'text-slate-300 hover:bg-slate-800/40 hover:text-white border border-transparent'
          } ${collapsed ? 'justify-center px-0' : 'px-3 text-[13px] font-medium'}`}
        >
          <Home className="h-4 w-4 shrink-0 text-blue-300" />
          {!collapsed && <span>Home</span>}
        </button>

        <button
          type="button"
          onClick={() => {
            onNewChat();
            setActiveSection('none');
          }}
          aria-label="New Chat"
          title="New Chat"
          className={`flex h-10 items-center gap-2.5 rounded-xl border border-blue-400/18 bg-[#0f172a] text-slate-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] hover:bg-[#15203a] hover:border-blue-400/30 transition-colors whitespace-nowrap ${
            collapsed ? 'justify-center px-0' : 'px-3 text-[13px] font-medium'
          }`}
        >
          <PlusCircle className="h-4 w-4 shrink-0 text-slate-200" />
          {!collapsed && <span>New Chat</span>}
        </button>

        <button
          type="button"
          onClick={onOpenChatWorkspace}
          aria-label="Open Chat workspace"
          title="Chat"
          className={`flex h-9 items-center gap-2.5 rounded-xl transition-colors whitespace-nowrap ${
            chatWorkspaceActive
              ? 'bg-blue-500/18 text-blue-100 border border-blue-400/25'
              : 'text-slate-300 hover:bg-slate-800/40 hover:text-white border border-transparent'
          } ${collapsed ? 'justify-center px-0' : 'px-3 text-[13px]'}`}
        >
          <MessageSquare className="h-4 w-4 shrink-0 text-slate-400" />
          {!collapsed && <span>Chat</span>}
        </button>

        <button
          type="button"
          onClick={() => toggleSection('search')}
          aria-expanded={activeSection === 'search'}
          aria-label="Search Chats"
          title="Search Chats"
          className={`flex h-9 items-center gap-2.5 rounded-xl transition-colors whitespace-nowrap ${
            activeSection === 'search'
              ? 'bg-slate-800/55 text-white'
              : 'text-slate-300 hover:bg-slate-800/40 hover:text-white'
          } ${collapsed ? 'justify-center px-0' : 'px-3 text-[13px]'}`}
        >
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          {!collapsed && <span>Search Chats</span>}
        </button>

        <button
          type="button"
          onClick={() => toggleSection('pinned')}
          aria-expanded={activeSection === 'pinned'}
          aria-label="Pinned"
          title="Pinned"
          className={`flex h-9 items-center gap-2.5 rounded-xl transition-colors whitespace-nowrap ${
            activeSection === 'pinned'
              ? 'bg-slate-800/55 text-white'
              : 'text-slate-300 hover:bg-slate-800/40 hover:text-white'
          } ${collapsed ? 'justify-center px-0' : 'px-3 text-[13px]'}`}
        >
          <Bookmark className="h-4 w-4 shrink-0 text-slate-400" />
          {!collapsed && (
            <span className="flex flex-1 items-center justify-between">
              <span>Pinned</span>
              {pinned.length > 0 && (
                <span className="font-mono-tabular text-[10px] text-slate-500">
                  {pinned.length}
                </span>
              )}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => toggleSection('history')}
          aria-expanded={activeSection === 'history'}
          aria-label="History"
          title="History"
          className={`flex h-9 items-center gap-2.5 rounded-xl transition-colors whitespace-nowrap ${
            activeSection === 'history'
              ? 'bg-slate-800/55 text-white'
              : 'text-slate-300 hover:bg-slate-800/40 hover:text-white'
          } ${collapsed ? 'justify-center px-0' : 'px-3 text-[13px]'}`}
        >
          <History className="h-4 w-4 shrink-0 text-slate-400" />
          {!collapsed && (
            <span className="flex flex-1 items-center justify-between">
              <span>History</span>
              {history.length > 0 && (
                <span className="font-mono-tabular text-[10px] text-slate-500">
                  {history.length}
                </span>
              )}
            </span>
          )}
        </button>
      </nav>

      {/* Expandable drawer region for Search / Pinned / History */}
      {!collapsed && activeSection !== 'none' ? (
        <div className="relative z-10 mt-2 flex min-h-0 flex-1 flex-col px-2.5 pb-2">
          {activeSection === 'search' && (
            <>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter chats..."
                aria-label="Search chats"
                autoFocus
                className="mb-2 h-8 w-full rounded-lg border border-slate-500/20 bg-[#090f1d] px-2.5 text-xs text-slate-200 placeholder-slate-500 outline-none focus:border-blue-400/45"
              />
              <div className="vision-scroll flex-1 overflow-y-auto space-y-0.5">
                {searchMatches.length === 0 ? (
                  <p className="px-2 py-2 text-xs text-slate-500">
                    {searchQuery ? 'No matching chats.' : 'No conversations yet.'}
                  </p>
                ) : (
                  searchMatches.map(renderChatItem)
                )}
              </div>
            </>
          )}

          {activeSection === 'pinned' && (
            <div className="vision-scroll flex-1 overflow-y-auto space-y-0.5">
              {pinned.length === 0 ? (
                <p className="px-2 py-2 text-xs text-slate-500">No pinned chats yet.</p>
              ) : (
                pinned.map(renderChatItem)
              )}
            </div>
          )}

          {activeSection === 'history' && (
            <div className="vision-scroll flex-1 overflow-y-auto space-y-0.5">
              {history.length === 0 ? (
                <p className="px-2 py-2 text-xs text-slate-500">No history yet.</p>
              ) : (
                history.map(renderChatItem)
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1" />
      )}

      {/* Footer navigation & user profile */}
      <div className="relative z-10 px-2.5 pb-3 space-y-0.5">
        <button
          type="button"
          onClick={onToggleStandby}
          aria-label={isAwake ? 'Enter Standby' : 'Wake VISION'}
          title={isAwake ? 'Assistant Awake — click for Standby' : 'Assistant in Standby — click to Wake'}
          className={`flex h-9 w-full items-center gap-2.5 rounded-xl border transition-colors whitespace-nowrap mb-1 ${
            isAwake
              ? 'border-slate-500/15 bg-[#090f1d] text-slate-200 hover:border-blue-400/35'
              : 'border-blue-400/35 bg-blue-500/15 text-blue-100 hover:bg-blue-500/25'
          } ${collapsed ? 'justify-center px-0' : 'px-3 text-[12px]'}`}
        >
          {isAwake ? (
            <Moon className="h-3.5 w-3.5 shrink-0 text-sky-400" />
          ) : (
            <Power className="h-3.5 w-3.5 shrink-0 text-blue-300" />
          )}
          {!collapsed && (
            <span className="truncate">{formatVoiceEngineStateLabel(voiceState)}</span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open Settings"
          title="Settings"
          className={`flex h-9 w-full items-center gap-2.5 rounded-xl text-slate-300 hover:bg-slate-800/45 hover:text-white transition-colors whitespace-nowrap ${
            collapsed ? 'justify-center px-0' : 'px-3 text-[13px]'
          }`}
        >
          <Settings className="h-4 w-4 shrink-0 text-slate-400" />
          {!collapsed && <span>Settings</span>}
        </button>

        <button
          type="button"
          onClick={onOpenAbout}
          aria-label="About VISION"
          title="About"
          className={`flex h-9 w-full items-center gap-2.5 rounded-xl text-slate-300 hover:bg-slate-800/45 hover:text-white transition-colors whitespace-nowrap ${
            collapsed ? 'justify-center px-0' : 'px-3 text-[13px]'
          }`}
        >
          <Info className="h-4 w-4 shrink-0 text-slate-400" />
          {!collapsed && <span>About</span>}
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          title={userEmail}
          className={`mt-2 flex w-full items-center gap-2.5 border-t border-slate-500/12 pt-3 pb-0.5 text-left hover:opacity-90 transition-opacity ${
            collapsed ? 'justify-center' : 'px-2'
          }`}
        >
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-violet-600 text-xs font-semibold text-white shadow-[0_0_12px_rgba(59,130,246,0.35)]">
            {(displayName || 'U').slice(0, 1).toUpperCase()}
          </div>
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-slate-200">
                {displayName}
              </span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
