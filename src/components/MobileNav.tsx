import { useState } from "react";
import { Home, List, CalendarDays, ListRestart, Settings, Target, Wand2, MoreHorizontal } from "lucide-react";
import { usePendingNotesCount } from "@/lib/notes";
import { cn } from "@/lib/utils";
import type { PageId } from "@/components/AppSidebar";

interface Props {
  currentPage: PageId;
  onNavigate: (page: PageId) => void;
  onOpenSettings: () => void;
}

const MAIN: { id: PageId; label: string; icon: React.ReactNode }[] = [
  { id: "home", label: "Главная", icon: <Home size={20} /> },
  { id: "tasks", label: "Задачи", icon: <List size={20} /> },
  { id: "braindump", label: "Разбор", icon: <Wand2 size={20} /> },
  { id: "history", label: "Календарь", icon: <CalendarDays size={20} /> },
];

const MORE: { id: PageId; label: string; icon: React.ReactNode }[] = [
  { id: "projects", label: "Проекты", icon: <Target size={18} /> },
  { id: "templates", label: "Регулярные дела", icon: <ListRestart size={18} /> },
];

/** Нижнее меню для телефонов; на широких экранах остаётся боковая панель. */
export function MobileNav({ currentPage, onNavigate, onOpenSettings }: Props) {
  const [moreOpen, setMoreOpen] = useState(false);
  const pendingNotes = usePendingNotesCount();
  const inMore = MORE.some((m) => m.id === currentPage) || currentPage === "info";

  const item = (active: boolean) =>
    cn(
      "relative flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 h-14 text-[10px] font-medium transition-colors active:scale-95",
      active ? "text-primary" : "text-muted-foreground"
    );

  return (
    <>
      {moreOpen && (
        <>
          <div className="md:hidden fixed inset-0 z-[94]" onClick={() => setMoreOpen(false)} />
          <div
            className="md:hidden fixed right-2 z-[96] w-56 rounded-xl border border-border bg-background shadow-lg p-1 animate-scale-in"
            style={{ bottom: "calc(4rem + env(safe-area-inset-bottom))" }}
          >
            {MORE.map((m) => (
              <button
                key={m.id}
                onClick={() => { setMoreOpen(false); onNavigate(m.id); }}
                className={cn(
                  "w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium",
                  currentPage === m.id ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted"
                )}
              >
                {m.icon} {m.label}
              </button>
            ))}
            <div className="border-t border-border my-1" />
            <button
              onClick={() => { setMoreOpen(false); onOpenSettings(); }}
              className="w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium text-foreground hover:bg-muted"
            >
              <Settings size={18} /> Настройки
            </button>
          </div>
        </>
      )}

      <nav
        aria-label="Основное меню"
        className="mobile-nav md:hidden fixed bottom-0 inset-x-0 z-[95] flex items-stretch border-t border-border bg-background shadow-[0_-4px_16px_rgb(0_0_0/0.06)]"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        {MAIN.map((m) => {
          const active = currentPage === m.id || (m.id === "tasks" && currentPage === "archive");
          return (
            <button
              key={m.id}
              data-paper-target={m.id === "home" ? "box" : undefined}
              onClick={() => { setMoreOpen(false); onNavigate(m.id); }}
              aria-current={active ? "page" : undefined}
              className={item(active)}
            >
              <span className="relative">
                {m.icon}
                {m.id === "braindump" && pendingNotes > 0 && (
                  <span className="absolute -top-1.5 -right-3 min-w-4 h-4 px-1 rounded-full bg-primary text-primary-foreground text-[10px] leading-4 text-center tabular-nums">
                    {pendingNotes}
                  </span>
                )}
              </span>
              <span className="truncate max-w-full px-0.5">{m.label}</span>
            </button>
          );
        })}
        <button
          onClick={() => setMoreOpen((o) => !o)}
          aria-expanded={moreOpen}
          className={item(inMore || moreOpen)}
        >
          <MoreHorizontal size={20} />
          <span>Ещё</span>
        </button>
      </nav>
    </>
  );
}
