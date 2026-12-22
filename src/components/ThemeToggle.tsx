import { Box, Sun, Moon, StickyNote } from "lucide-react";

export type VisualMode = "light" | "dark" | "3d" | "3d-dark";

export const is3dMode = (mode: VisualMode) => mode === "3d" || mode === "3d-dark";
export const isDarkMode = (mode: VisualMode) => mode === "dark" || mode === "3d-dark";

const compose = (threeD: boolean, dark: boolean): VisualMode =>
  threeD ? (dark ? "3d-dark" : "3d") : dark ? "dark" : "light";

interface Props {
  mode: VisualMode;
  onChange: (mode: VisualMode) => void;
}

const btn =
  "flex h-9 w-9 items-center justify-center rounded-lg border border-border/70 bg-background/80 text-foreground shadow-sm backdrop-blur transition-all hover:bg-muted active:scale-90";

/** Две независимые кнопки: день/ночь и вид главной (карточки или 3D-стол). */
export function ThemeToggle({ mode, onChange }: Props) {
  const dark = isDarkMode(mode);
  const threeD = is3dMode(mode);
  const themeLabel = dark ? "Включить светлую тему" : "Включить тёмную тему";
  const viewLabel = threeD ? "Показать карточками" : "Показать 3D-стол";

  return (
    <>
      <button onClick={() => onChange(compose(threeD, !dark))} className={btn} title={themeLabel} aria-label={themeLabel}>
        {dark ? <Sun size={16} /> : <Moon size={16} />}
      </button>
      <button onClick={() => onChange(compose(!threeD, dark))} className={btn} title={viewLabel} aria-label={viewLabel}>
        {threeD ? <StickyNote size={16} /> : <Box size={16} />}
      </button>
    </>
  );
}
