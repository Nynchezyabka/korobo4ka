import { LocationToggle } from "@/components/LocationToggle";
import { getCurrentLocation, fitsLocation } from "@/lib/location";
import type { TaskLocation } from "@/types";
import { useState, useCallback, useEffect, createContext, useContext, useRef } from "react";
import { ArrowLeft } from "lucide-react";
import { Task, TaskTemplate, CategoryId } from "@/types";
import { initTaskStore, loadTasks, saveTasks, getNextId, exportTasksToFile, importTasksFromFile } from "@/lib/taskStore";
import { dbGetMeta, dbSetMeta } from "@/lib/db";
import { Dashboard } from "@/components/Dashboard";
import { TaskListPanel } from "@/components/TaskListPanel";
import { ProjectsPanel } from "@/components/ProjectsPanel";
import { BraindumpPanel } from "@/components/BraindumpPanel";

import { TimerScreen } from "@/components/TimerScreen";
import { AddTaskModal } from "@/components/AddTaskModal";
import type { RecurrencePatch } from "@/components/RecurrenceFields";
import { ThemeToggle, VisualMode, is3dMode, isDarkMode } from "@/components/ThemeToggle";
import { ThreeDashboard } from "@/components/ThreeDashboard";
import { InfoPage } from "@/components/InfoPage";
import { TemplatesPanel } from "@/components/TemplatesPanel";
import { AppSidebar, PageId } from "@/components/AppSidebar";
import { MobileNav } from "@/components/MobileNav";
import { haptic } from "@/lib/haptics";
import { HistoryModal } from "@/components/HistoryModal";
import { OnboardingScreen } from "@/components/OnboardingScreen";
import { QuickAddBar } from "@/components/QuickAddBar";
import { SettingsModal, applySkin, loadSkin } from "@/components/SettingsModal";
import { WhatsNewModal } from "@/components/WhatsNewModal";
import { APP_VERSION, CHANGELOG, ChangelogEntry, entriesSince, getSeenVersion, markVersionSeen } from "@/lib/changelog";
import { processRecurringTemplates, createNextInstance } from "@/lib/recurring";
import { sendNotification, scheduleTaskReminders } from "@/lib/notifications";
import { toast } from "sonner";

interface AppContextValue {
  tasks: Task[];
  setTasks: (fn: (prev: Task[]) => Task[]) => void;
  openTimer: (task: Task) => void;
  openAddModal: (category?: CategoryId, restrictCategories?: CategoryId[], scheduledFor?: number) => void;
  templates: TaskTemplate[];
  saveTemplates: (tpls: TaskTemplate[]) => void;
  completeTaskWithRecurrence: (id: number) => void;
  addQuickTask: (text: string, scheduledFor?: number, category?: CategoryId) => void;
  navigate: (page: PageId) => void;
}

export const AppContext = createContext<AppContextValue>(null!);
export const useApp = () => useContext(AppContext);

const REMINDERS_KEY = "daily_reminders";
const REMINDER_LAST_KEY = "daily_reminders_last";

interface DailyReminders {
  enabled: boolean;
  times: string[]; // ["09:00", "18:00"]
}

function loadReminders(): DailyReminders {
  try {
    const raw = localStorage.getItem(REMINDERS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return { enabled: false, times: ["09:00"] };
}

function formatTodayHeader(d: Date): string {
  return new Intl.DateTimeFormat("ru-RU", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(d);
}

export default function App() {
  const [tasks, setTasksRaw] = useState<Task[]>([]);
  const [templates, setTemplatesRaw] = useState<TaskTemplate[]>([]);
  const [ready, setReady] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [currentPage, setPageRaw] = useState<PageId>("home");
  const [pageHistory, setPageHistory] = useState<PageId[]>([]);
  const currentPageRef = useRef<PageId>("home");
  const setCurrentPage = (p: PageId) => {
    if (p === currentPageRef.current) return;
    setPageHistory((h) => [...h.slice(-19), currentPageRef.current]);
    currentPageRef.current = p;
    setPageRaw(p);
  };
  const goBack = () => {
    setPageHistory((h) => {
      const prev = h[h.length - 1] ?? "home";
      currentPageRef.current = prev;
      setPageRaw(prev);
      if (prev !== "tasks") setTasksFilter(null);
      return h.slice(0, -1);
    });
  };
  const [timerTask, setTimerTask] = useState<Task | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addModalCategory, setAddModalCategory] = useState<CategoryId>(0);
  const [addModalRestrict, setAddModalRestrict] = useState<CategoryId[] | null>(null);
  const [tasksFilter, setTasksFilter] = useState<CategoryId[] | null>(null);
  const [headerDate, setHeaderDate] = useState(() => formatTodayHeader(new Date()));
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [whatsNew, setWhatsNew] = useState<ChangelogEntry[] | null>(null);
  const [visualMode, setVisualMode] = useState<VisualMode>(() => {
    const saved = localStorage.getItem("visual_mode");
    if (saved === "light" || saved === "dark" || saved === "3d" || saved === "3d-dark") return saved;
    return localStorage.getItem("theme") === "dark" || (!localStorage.getItem("theme") && window.matchMedia("(prefers-color-scheme: dark)").matches) ? "dark" : "light";
  });

  useEffect(() => {
    localStorage.setItem("visual_mode", visualMode);
    const root = document.documentElement;
    root.classList.toggle("three-mode", is3dMode(visualMode));
    root.classList.toggle("dark", isDarkMode(visualMode));
    if (!is3dMode(visualMode)) {
      localStorage.setItem("theme", visualMode);
    }
  }, [visualMode]);

  // Show "What's new" once after an update
  useEffect(() => {
    // Existing users (pre-changelog) have no stored version — treat them as coming from 5.0
    const isReturning = !!localStorage.getItem("onboarding_done");
    const seen = getSeenVersion() ?? (isReturning ? "5.0" : null);
    if (!seen) {
      markVersionSeen();
      return;
    }
    const pending = entriesSince(seen);
    if (pending.length) setWhatsNew(pending);
    else markVersionSeen();
  }, []);



  // Initialize IndexedDB and load tasks + templates
  useEffect(() => {
    Promise.all([
      initTaskStore(),
      dbGetMeta<TaskTemplate[]>("templates"),
    ]).then(([loaded, tpls]) => {
      setTasksRaw(loaded);
      setTemplatesRaw(tpls ?? []);
      if (!localStorage.getItem("onboarding_done") && loaded.length === 0) {
        setShowOnboarding(true);
      }
      setReady(true);
    });
  }, []);

  const setTasks = useCallback((fn: (prev: Task[]) => Task[]) => {
    setTasksRaw((prev) => {
      const next = fn(prev);
      saveTasks(next);
      return next;
    });
  }, []);

  // Process recurring templates on load and every 30 minutes
  useEffect(() => {
    if (!ready || templates.length === 0) return;
    const process = () => {
      const { newTasks, updatedTemplates } = processRecurringTemplates(templates, tasks);
      if (newTasks.length > 0) {
        let nextId = getNextId(tasks);
        const tasksToAdd = newTasks.map((t) => ({ ...t, id: nextId++ }));
        setTasks((prev) => [...prev, ...tasksToAdd]);
      }
      if (updatedTemplates) {
        setTemplatesRaw(updatedTemplates);
        dbSetMeta("templates", updatedTemplates);
      }
    };
    process();
    const interval = setInterval(process, 30 * 60 * 1000);
    return () => clearInterval(interval);
  }, [ready, templates.length]); // eslint-disable-line

  // Daily reminders scheduler
  useEffect(() => {
    if (!ready) return;
    const tick = () => {
      const cfg = loadReminders();
      if (!cfg.enabled || cfg.times.length === 0) return;
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, "0");
      const mm = String(now.getMinutes()).padStart(2, "0");
      const cur = `${hh}:${mm}`;
      if (!cfg.times.includes(cur)) return;
      const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${cur}`;
      const last = localStorage.getItem(REMINDER_LAST_KEY);
      if (last === todayKey) return;
      localStorage.setItem(REMINDER_LAST_KEY, todayKey);

      const active = tasks.filter((t) => !t.completed && t.active);
      const top = active.slice(0, 5).map((t, i) => `${i + 1}) ${t.text}`).join("\n");
      const body = active.length === 0
        ? "На сегодня задач нет — отдыхайте 🌿"
        : `Дела на сегодня (${active.length}):\n${top}`;
      sendNotification("🎁 Коробочка — план на день", { body, tag: "daily-reminder" });
      // soft beep when app is open
      try {
        const Ctx = (window.AudioContext || (window as any).webkitAudioContext);
        if (Ctx) {
          const c = new Ctx();
          const o = c.createOscillator();
          const g = c.createGain();
          o.frequency.value = 660;
          g.gain.setValueAtTime(0.0001, c.currentTime);
          g.gain.exponentialRampToValueAtTime(0.2, c.currentTime + 0.05);
          g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.6);
          o.connect(g).connect(c.destination);
          o.start();
          o.stop(c.currentTime + 0.7);
          setTimeout(() => c.close(), 800);
        }
      } catch {}
    };
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, [ready, tasks]);

  // Per-task reminders scheduler
  useEffect(() => {
    if (!ready) return;
    scheduleTaskReminders(tasks);
  }, [ready, tasks]);

  // Apply saved skin once
  useEffect(() => { applySkin(loadSkin()); }, []);

  // Hide the quick-add bar while a full-screen sheet is open
  useEffect(() => {
    const handler = (e: Event) => setOverlayOpen(!!(e as CustomEvent).detail);
    window.addEventListener("korobochka:overlay", handler as EventListener);
    return () => window.removeEventListener("korobochka:overlay", handler as EventListener);
  }, []);

  // Update header date at midnight
  useEffect(() => {
    const t = setInterval(() => setHeaderDate(formatTodayHeader(new Date())), 60_000);
    return () => clearInterval(t);
  }, []);

  const saveTemplates = useCallback((tpls: TaskTemplate[]) => {
    setTemplatesRaw(tpls);
    dbSetMeta("templates", tpls);
  }, []);

  const openTimer = useCallback((task: Task) => {
    setTimerTask(task);
  }, []);

  const [addModalWhen, setAddModalWhen] = useState<number | null>(null);
  const openAddModal = useCallback((category?: CategoryId, restrictCategories?: CategoryId[], scheduledFor?: number) => {
    setAddModalWhen(scheduledFor ?? null);
    setAddModalCategory(category ?? 0);
    setAddModalRestrict(restrictCategories ?? null);
    setAddModalOpen(true);
  }, []);

  const handleAddTask = useCallback((text: string, category: CategoryId, subcategory?: string, recurrence?: RecurrencePatch, scheduledFor?: number | null, location?: TaskLocation) => {
    const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) return;

    if (recurrence) {
      // Create one template + one immediate task instance per line (usually 1)
      setTemplatesRaw((prevT) => {
        const startId = prevT.reduce((m, t) => Math.max(m, t.id), 0) + 1;
        const newTpls: TaskTemplate[] = lines.map((line, i) => ({
          id: startId + i,
          text: line,
          category,
          subcategory,
          ...recurrence,
          active: true,
        }));
        const merged = [...prevT, ...newTpls];
        dbSetMeta("templates", merged);

        setTasks((prev) => {
          let nextId = getNextId(prev);
          const created = newTpls.map((tpl) => ({ ...createNextInstance(tpl, new Date()), id: nextId++ }));
          return [...prev, ...created];
        });
        return merged;
      });
      toast.success(`Регулярное дело создано`);
      return;
    }

    setTasks((prev) => {
      let nextId = getNextId(prev);
      const newTasks = lines.map((line) => {
        const t: Task = {
          id: nextId++,
          text: line,
          category,
          completed: false,
          active: true,
          statusChangedAt: Date.now(),
        };
        if (subcategory) t.subcategory = subcategory;
        if (location && location !== "any") t.location = location;
        if (scheduledFor) t.scheduledFor = scheduledFor;
        return t;
      });
      return [...prev, ...newTasks];
    });
    toast.success(`Добавлено ${lines.length} задач(и)`);
  }, [setTasks]);

  /** Quick add — used by QuickAddBar (voice + text) */
  const addQuickTask = useCallback((text: string, scheduledFor?: number, category: CategoryId = 0) => {
    if (!text.trim()) return;
    setTasks((prev) => {
      const nextId = getNextId(prev);
      const t: Task = {
        id: nextId,
        text: text.trim(),
        category,
        completed: false,
        active: true,
        statusChangedAt: Date.now(),
      };
      if (scheduledFor) t.scheduledFor = scheduledFor;
      return [...prev, t];
    });
  }, [setTasks]);

  /** Complete task; if it has a templateId, schedule next instance. */
  const completeTaskWithRecurrence = useCallback((id: number) => {
    setTasks((prev) => {
      const task = prev.find((t) => t.id === id);
      if (!task) return prev;
      const updated = prev.map((t) =>
        t.id === id ? { ...t, completed: true, statusChangedAt: Date.now() } : t
      );
      if (task.templateId) {
        const tpl = templates.find((tt) => tt.id === task.templateId);
        if (tpl && tpl.active) {
          // only create next if no other pending exists
          const hasPending = updated.some((t) => t.templateId === tpl.id && !t.completed);
          if (!hasPending) {
            const nextId = getNextId(updated);
            const inst = createNextInstance(tpl, new Date());
            updated.push({ ...inst, id: nextId });
            const next = new Date(inst.scheduledFor!);
            toast.info(`Следующая «${tpl.text}» — ${next.toLocaleDateString("ru-RU")} в ${String(next.getHours()).padStart(2, "0")}:00`);
          }
        }
      }
      return updated;
    });
  }, [templates, setTasks]);

  const handleRandomTask = useCallback((categories: CategoryId[]) => {
    const now = Date.now();
    const active = tasks.filter(
      (t) => categories.includes(t.category) && t.active && !t.completed
        && (!t.scheduledFor || t.scheduledFor <= now)
    );
    const here = getCurrentLocation();
    const fitting = active.filter((t) => fitsLocation(t, here));
    if (active.length === 0) {
      toast.info("В этой коробочке пусто — можно выдохнуть");
      return;
    }
    if (fitting.length === 0) {
      toast.info(here === "home" ? "Здесь только рабочие дела — дома можно отдохнуть" : "Здесь только домашние дела — они подождут");
      return;
    }
    const task = fitting[Math.floor(Math.random() * fitting.length)];
    haptic("light");
    openTimer(task);
  }, [tasks, openTimer]);

  const handleExport = useCallback(() => {
    exportTasksToFile(tasks);
    toast.success("Задачи экспортированы");
  }, [tasks]);

  const handleImport = useCallback(async (file: File) => {
    try {
      const imported = await importTasksFromFile(file);
      setTasks(() => imported);
      toast.success(`Импортировано ${imported.length} задач`);
    } catch (err: any) {
      toast.error(err.message);
    }
  }, [setTasks]);

  const handleViewTasks = useCallback((categories?: CategoryId[]) => {
    setTasksFilter(categories ?? null);
    setCurrentPage("tasks");
  }, []);

  const ctx: AppContextValue = {
    tasks, setTasks, openTimer, openAddModal,
    templates, saveTemplates, completeTaskWithRecurrence, addQuickTask,
    navigate: (p: PageId) => { if (p !== "tasks") setTasksFilter(null); setCurrentPage(p); },
  };

  if (!ready) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-primary animate-pulse text-xl font-display">🎁 Загрузка...</div>
      </div>
    );
  }

  if (showOnboarding) {
    return <OnboardingScreen onComplete={() => setShowOnboarding(false)} />;
  }

  const renderPage = () => {
    switch (currentPage) {
      case "tasks":
        return <TaskListPanel showArchive={false} restrictCategories={tasksFilter} onClearFilter={() => setTasksFilter(null)} />;
      case "projects":
        return <ProjectsPanel />;
      case "braindump":
        return <BraindumpPanel />;
      case "archive":
        return <TaskListPanel showArchive={true} />;

      case "history":
        return <HistoryModal />;
      case "templates":
        return <TemplatesPanel templates={templates} onSave={saveTemplates} />;
      case "info":
        return <InfoPage />;
      default:
        return is3dMode(visualMode)
          ? <ThreeDashboard onRandomTask={handleRandomTask} onViewTasks={handleViewTasks} />
          : <Dashboard onRandomTask={handleRandomTask} onViewTasks={handleViewTasks} />;
    }
  };

  return (
    <AppContext.Provider value={ctx}>
      <AppSidebar
        currentPage={currentPage}
        onNavigate={(p) => { if (p !== "tasks") setTasksFilter(null); setCurrentPage(p); }}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <MobileNav
        currentPage={currentPage}
        onNavigate={(p) => { if (p !== "tasks") setTasksFilter(null); setCurrentPage(p); }}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <div className="md:ml-12 transition-all duration-300">
        <div className={is3dMode(visualMode) && currentPage === "home" ? "relative z-10 mx-auto p-2.5" : "max-w-4xl mx-auto p-2.5 pb-32"}>
          {/* Header */}
          <header className={is3dMode(visualMode) && currentPage === "home" ? "three-header pointer-events-none relative z-20 text-center pt-1" : "text-center mb-4 pt-1 relative"}>
            {currentPage !== "home" && (
              <button
                onClick={goBack}
                className="pointer-events-auto absolute left-0 top-1 z-10 inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs sm:text-sm text-muted-foreground hover:bg-muted hover:text-foreground active:scale-95 transition-all"
                title="Назад"
              >
                <ArrowLeft size={16} /> <span className="hidden sm:inline">Назад</span>
              </button>
            )}
            <div className="theme-toggle-wrap pointer-events-auto absolute right-0 top-1 flex items-center gap-1.5 z-10">
              <ThemeToggle mode={visualMode} onChange={setVisualMode} />
            </div>
            <h1 className="font-display text-2xl sm:text-4xl text-primary drop-shadow-sm animate-fade-in px-20 sm:px-24">
              🎁 КОРОБОЧКА {APP_VERSION}
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1 capitalize animate-fade-in">
              {headerDate}
            </p>
            {currentPage === "home" && (
              <div className="mt-2 flex justify-center">
                <LocationToggle className="pointer-events-auto" />
              </div>
            )}
          </header>

          {/* Page content */}
          {renderPage()}
        </div>
      </div>

      {timerTask && (
        <TimerScreen task={timerTask} onClose={() => setTimerTask(null)} />
      )}

      {/* Unified bottom bar — visible on Home and inside Timer */}
      {(currentPage === "home" || timerTask) && !addModalOpen && !overlayOpen && !settingsOpen && (
        <QuickAddBar inTimer={!!timerTask} />
      )}

      {settingsOpen && (
        <SettingsModal
          onClose={() => setSettingsOpen(false)}
          onExport={handleExport}
          onImport={handleImport}
          onOpenArchive={() => setCurrentPage("archive")}
          onOpenInfo={() => setCurrentPage("info")}
          onOpenWhatsNew={() => setWhatsNew(CHANGELOG.slice(0, 1))}
        />
      )}

      {whatsNew && (
        <WhatsNewModal entries={whatsNew} onClose={() => setWhatsNew(null)} />
      )}

      {/* Add modal */}
      {addModalOpen && (
        <AddTaskModal
          defaultCategory={addModalCategory}
          restrictCategories={addModalRestrict}
          initialScheduledFor={addModalWhen}
          onAdd={handleAddTask}
          onClose={() => setAddModalOpen(false)}
        />
      )}
    </AppContext.Provider>
  );
}
