import { LOCATIONS, setCurrentLocation, useCurrentLocation } from "@/lib/location";
import { cn } from "@/lib/utils";

/** «Где я сейчас?» — случайная задача берёт только подходящие дела */
export function LocationToggle({ className }: { className?: string }) {
  const current = useCurrentLocation();
  return (
    <div
      role="group"
      aria-label="Где я сейчас?"
      title="Где я сейчас? Случайное дело подбирается под это место"
      className={cn("location-toggle inline-flex items-center rounded-full border border-border/60 bg-background/70 p-0.5 backdrop-blur", className)}
    >
      {LOCATIONS.map((l) => (
        <button
          key={l.id}
          onClick={() => setCurrentLocation(l.id)}
          aria-pressed={current === l.id}
          className={cn(
            "text-[11px] sm:text-xs px-2.5 py-1 rounded-full transition-all active:scale-95 whitespace-nowrap",
            current === l.id
              ? "bg-primary/15 text-foreground font-semibold"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <l.icon size={12} className="inline -mt-0.5 mr-1" />{l.label}
        </button>
      ))}
    </div>
  );
}
