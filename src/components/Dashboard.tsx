import { SECTIONS, CategoryId } from "@/types";
import { useApp } from "@/App";
import { cn } from "@/lib/utils";
import { notesCountLabel } from "@/lib/plural";
import { Dices, Plus, ListChecks } from "lucide-react";

const sectionColors: Record<string, string> = {
  mandatory: "bg-cat-1-bg border-t-[8px] border-t-cat-1",
  security: "bg-cat-2-bg border-t-[8px] border-t-cat-2",
  joys: "bg-cat-3-bg border-t-[8px] border-t-cat-3",
};

interface Props {
  onRandomTask: (categories: CategoryId[]) => void;
  onViewTasks?: (categories?: CategoryId[]) => void;
}

const cornerBtn =
  "flex items-center justify-center w-10 h-10 rounded-full text-foreground/55 hover:text-foreground hover:bg-white/50 dark:hover:bg-white/15 active:scale-90 transition-all";

export function Dashboard({ onRandomTask, onViewTasks }: Props) {
  const { tasks, openAddModal } = useApp();

  const countActive = (cats: CategoryId[]) =>
    tasks.filter((t) => cats.includes(t.category) && t.active && !t.completed).length;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      {SECTIONS.map((section, idx) => {
        const active = countActive(section.categories);
        const empty = active === 0;
        const mainAction = () =>
          empty ? openAddModal(section.categories[0], section.categories) : onRandomTask(section.categories);

        return (
          <div
            key={section.sectionClass}
            role="button"
            tabIndex={0}
            aria-label={`${section.title}: ${empty ? "добавить дело" : "вытянуть дело"}`}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); mainAction(); } }}
            className={cn(
              "rounded-lg shadow-sm px-5 pt-11 pb-5 relative overflow-hidden cursor-pointer transition-all hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] active:shadow-sm animate-fade-in aspect-auto sm:aspect-square flex flex-col items-center justify-center",
              sectionColors[section.sectionClass]
            )}
            style={{ animationDelay: `${idx * 80}ms`, animationFillMode: "both" }}
            onClick={mainAction}
          >
            <div className="absolute top-1 right-1 flex">
              <button
                onClick={(e) => { e.stopPropagation(); onViewTasks?.(section.categories); }}
                className={cornerBtn}
                title="Посмотреть весь список"
                aria-label={`${section.title}: посмотреть весь список`}
              >
                <ListChecks size={18} />
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); openAddModal(section.categories[0], section.categories); }}
                className={cornerBtn}
                title="Добавить дело"
                aria-label={`${section.title}: добавить дело`}
              >
                <Plus size={18} />
              </button>
            </div>

            <h2 className="font-display text-2xl sm:text-xl md:text-2xl text-center leading-tight">
              {section.title}
            </h2>
            <p className="text-sm sm:text-xs font-semibold text-foreground/60 mt-2">
              {notesCountLabel(active)}
            </p>

            <span className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/60 dark:bg-white/20 text-sm font-semibold shadow-sm">
              {empty ? <Plus size={17} /> : <Dices size={17} />}
              {empty ? "Положить дело" : "Вытянуть дело"}
            </span>
          </div>
        );
      })}
    </div>
  );
}
