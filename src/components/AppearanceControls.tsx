"use client";

import { useRef } from "react";
import { usePreferences } from "@/components/PreferencesProvider";
import type { MotionPreference, ThemePreference } from "@/lib/preferences";
import { nextRadioIndex } from "@/lib/rovingRadio";

const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const MOTION_OPTIONS: { value: MotionPreference; label: string }[] = [
  { value: "system", label: "System" },
  { value: "full", label: "On" },
  { value: "reduced", label: "Off" },
];

export default function AppearanceControls() {
  const { theme, motion, setTheme, setMotion } = usePreferences();
  const themeRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const motionRefs = useRef<(HTMLButtonElement | null)[]>([]);

  return (
    <div className="settings-look">
      <div className="settings-look-block">
        <span className="settings-row-label" id="appearance-theme-label">Theme</span>
        <div className="segmented" role="radiogroup" aria-labelledby="appearance-theme-label">
          {THEME_OPTIONS.map((option, index) => {
            const active = theme === option.value;
            return (
              <button
                key={option.value}
                ref={(el) => {
                  themeRefs.current[index] = el;
                }}
                type="button"
                role="radio"
                aria-checked={active}
                tabIndex={active ? 0 : -1}
                className={`segmented-item pressable${active ? " is-active" : ""}`}
                onClick={() => setTheme(option.value)}
                onKeyDown={(e) => {
                  const next = nextRadioIndex(e.key, index, THEME_OPTIONS.length);
                  if (next == null) return;
                  e.preventDefault();
                  setTheme(THEME_OPTIONS[next].value);
                  themeRefs.current[next]?.focus();
                }}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="settings-look-block">
        <span className="settings-row-label" id="appearance-motion-label">Motion</span>
        <div className="segmented" role="radiogroup" aria-labelledby="appearance-motion-label">
          {MOTION_OPTIONS.map((option, index) => {
            const active = motion === option.value;
            return (
              <button
                key={option.value}
                ref={(el) => {
                  motionRefs.current[index] = el;
                }}
                type="button"
                role="radio"
                aria-checked={active}
                tabIndex={active ? 0 : -1}
                className={`segmented-item pressable${active ? " is-active" : ""}`}
                onClick={() => setMotion(option.value)}
                onKeyDown={(e) => {
                  const next = nextRadioIndex(e.key, index, MOTION_OPTIONS.length);
                  if (next == null) return;
                  e.preventDefault();
                  setMotion(MOTION_OPTIONS[next].value);
                  motionRefs.current[next]?.focus();
                }}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
