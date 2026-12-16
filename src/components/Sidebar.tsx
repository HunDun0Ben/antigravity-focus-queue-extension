import { ChevronDown, ChevronRight, Folder, Plus } from 'lucide-react';
import type { SimConversation, SimProject } from '../simulator/types';

interface SidebarProps {
  projects: SimProject[];
  conversations: SimConversation[];
  activeCascadeId: string;
  collapsedProjects: Record<string, boolean>;
  onToggleProject: (projectId: string) => void;
  onSelectConversation: (cascadeId: string) => void;
  onCreateConversation: () => void;
}

export function Sidebar({
  projects,
  conversations,
  activeCascadeId,
  collapsedProjects,
  onToggleProject,
  onSelectConversation,
  onCreateConversation
}: SidebarProps) {
  return (
    <aside
      role="navigation"
      aria-label="Sidebar"
      className="w-[256px] shrink-0 h-full flex flex-col border-r select-none"
      style={{
        backgroundColor: 'var(--sidebar)',
        borderColor: 'var(--border)',
        color: 'var(--foreground)'
      }}
    >
      <div
        className="h-12 px-4 flex items-center justify-between border-b shrink-0"
        style={{ borderColor: 'var(--border)' }}
      >
        <span className="text-[13.5px] font-semibold tracking-tight whitespace-nowrap shrink-0">
          Antigravity
        </span>
        <button
          type="button"
          onClick={onCreateConversation}
          className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 hover:opacity-90"
          style={{
            backgroundColor: 'var(--muted)',
            color: 'var(--foreground)'
          }}
          title="Start a new simulated conversation"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New</span>
        </button>
      </div>

      <div
        data-testid="sidebar-navigation-items"
        className="flex-1 overflow-y-auto px-2 py-3 space-y-3"
      >
        {projects.map((project) => {
          const isCollapsed = Boolean(collapsedProjects[project.id]);
          const items = conversations.filter((c) => c.projectId === project.id);

          return (
            <div key={project.id} className="space-y-0.5">
              <button
                type="button"
                onClick={() => onToggleProject(project.id)}
                className="w-full px-2 py-1.5 rounded-md flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer text-left hover:bg-[var(--muted)]"
                style={{ color: 'var(--muted-foreground)' }}
                aria-expanded={!isCollapsed}
              >
                {isCollapsed ? (
                  <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-75" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-75" />
                )}
                <Folder className="w-3.5 h-3.5 shrink-0 opacity-75" />
                <span className="truncate flex-1">{project.name}</span>
                <span className="text-[11px] tabular-nums opacity-70">{items.length}</span>
              </button>

              {!isCollapsed && (
                <div className="pl-3 space-y-0.5">
                  {items.map((conv) => {
                    const isActive = conv.cascadeId === activeCascadeId;
                    const isPending = Boolean(conv.pendingAction);
                    const isRunning = !isPending && (conv.status === 'RUNNING' || conv.status === 'BUSY');

                    return (
                      <button
                        key={conv.cascadeId}
                        type="button"
                        onClick={() => onSelectConversation(conv.cascadeId)}
                        className="w-full h-8 px-2.5 rounded-md flex items-center gap-2 text-[12.5px] transition-colors cursor-pointer text-left"
                        style={{
                          backgroundColor: isActive ? 'var(--muted)' : 'transparent',
                          color: isActive ? 'var(--foreground)' : 'var(--muted-foreground)',
                          fontWeight: isActive ? 500 : 400
                        }}
                      >
                        <span className="truncate flex-1">{conv.title}</span>
                        {isPending && (
                          <span
                            className="text-[10.5px] font-medium shrink-0"
                            style={{ color: 'var(--warning)' }}
                          >
                            Wait
                          </span>
                        )}
                        {isRunning && (
                          <span
                            className="text-[10.5px] font-medium shrink-0"
                            style={{ color: 'var(--primary)' }}
                          >
                            Run
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div
        className="px-4 py-2.5 border-t text-[11px] shrink-0"
        style={{
          borderColor: 'var(--border)',
          color: 'var(--muted-foreground)'
        }}
      >
        <div className="truncate">Collapsed projects hide chats natively</div>
      </div>
    </aside>
  );
}
