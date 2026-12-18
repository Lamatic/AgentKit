"use client";

import { useEffect, useState } from "react";

type Theme = "system" | "light" | "dark";
const OPTIONS: { value: Theme; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

function readSaved(): Theme {
  try {
    const t = localStorage.getItem("theme");
    return t === "light" || t === "dark" ? t : "system";
  } catch {
    return "system";
  }
}

/** System / Light / Dark. The choice is kept per device and never sent anywhere. */
export function ThemeSwitch() {
  const [theme, setTheme] = useState<Theme>("system");

  useEffect(() => setTheme(readSaved()), []);

  function choose(next: Theme) {
    setTheme(next);
    const root = document.documentElement;
    if (next === "system") delete root.dataset.theme;
    else root.dataset.theme = next;
    try {
      if (next === "system") localStorage.removeItem("theme");
      else localStorage.setItem("theme", next);
    } catch {
      // storage can be blocked (private mode); the theme still applies for this visit
    }
  }

  return (
    <fieldset className="flex items-center gap-1 text-sm">
      <legend className="sr-only">Appearance</legend>
      {OPTIONS.map((o) => (
        <label
          key={o.value}
          className={`cursor-pointer rounded-md px-2.5 py-1.5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus ${
            theme === o.value ? "bg-paper text-ink shadow-[inset_0_0_0_1px_var(--line)]" : "text-ink-soft hover:text-ink"
          }`}
        >
          <input
            type="radio"
            name="theme"
            value={o.value}
            checked={theme === o.value}
            onChange={() => choose(o.value)}
            className="sr-only"
          />
          {o.label}
        </label>
      ))}
    </fieldset>
  );
}
