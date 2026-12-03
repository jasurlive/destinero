import { useId, type ReactNode } from "react";
import { FiCheck, FiMaximize, FiMinimize } from "react-icons/fi";
import { PiFlagPennantFill, PiHeartbeatFill } from "react-icons/pi";
import { BiSolidPlaneAlt } from "react-icons/bi";
import { FaHiking } from "react-icons/fa";
import { HiMiniViewfinderCircle } from "react-icons/hi2";
import { IoLocationSharp } from "react-icons/io5";
import "../css/settings.css";
import { useTheme } from "../hooks/useTheme";
import { useFullscreen } from "../hooks/useFullscreen";
import { useLocale } from "../hooks/useLocale";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { isDarkTheme, type Theme } from "../lib/themes";
import type { MessageKey } from "../locales";
import type { PinType } from "../map/types";
import LanguageSwitch from "../shared/LanguageSwitch";
import { THEME_ICONS } from "../shared/ThemeIcons";

const PINS: { type: PinType; icon: ReactNode }[] = [
  { type: "visited", icon: <PiFlagPennantFill /> },
  { type: "planned", icon: <BiSolidPlaneAlt /> },
  { type: "highlighted", icon: <PiHeartbeatFill /> },
  { type: "searched", icon: <HiMiniViewfinderCircle /> },
  { type: "live", icon: <FaHiking /> },
  { type: "clicked", icon: <IoLocationSharp /> },
];

// keep in sync with the shortcuts in Menu.tsx and map/NextDestination.tsx
// 1–9: number keys open the sidebar items in order, 0 = Settings
const SHORTCUTS: { keys: string[]; action: MessageKey }[] = [
  { keys: ["N"], action: "settings.shortcut.next" },
  { keys: ["Ctrl", "K"], action: "settings.shortcut.search" },
  { keys: ["Ctrl", "J"], action: "settings.shortcut.theme" },
  { keys: ["`"], action: "settings.shortcut.sidebar" },
  { keys: ["1–0"], action: "settings.shortcut.pages" },
  { keys: ["Esc"], action: "settings.shortcut.fullscreen" },
];

const TIPS: MessageKey[] = [
  "settings.tip.next",
  "settings.tip.click",
  "settings.tip.legend",
  "settings.tip.theme",
];

// section = title with a divider line, then its content
function Section({ title, className = "", children }: { title: string; className?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className={`settings-section ${className}`} aria-labelledby={id}>
      <h2 id={id} className="settings-section-title">{title}</h2>
      {children}
    </section>
  );
}

// a tile that renders in its own palette (data-theme scopes the CSS variables)
function ThemeTile({ t, label, active, onPick }: { t: Theme; label: string; active: boolean; onPick: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={active} aria-label={label} className="theme-tile" onClick={onPick}>
      <span className="theme-preview" data-theme={t} aria-hidden="true">
        <span className="theme-preview-side" />
        <span className="theme-preview-body">
          <span className="theme-preview-line is-strong" />
          <span className="theme-preview-line" />
          <span className="theme-preview-chip" />
        </span>
      </span>
      <span className="theme-tile-label">
        {THEME_ICONS[t]}
        {label}
        {active && <FiCheck className="theme-tile-check" />}
      </span>
    </button>
  );
}

export default function Settings() {
  const { theme, setTheme, themes } = useTheme();
  const { fullscreen, toggleFullscreen, supported } = useFullscreen();
  const { t } = useLocale();
  useDocumentTitle(t("settings.title"));

  const groups = [
    { label: t("settings.light"), list: themes.filter((th) => !isDarkTheme(th)) },
    { label: t("settings.dark"), list: themes.filter(isDarkTheme) },
  ];

  const [before, after] = t("settings.dataText").split("{file}");
  const [middle, end] = after.split("{columns}");

  return (
    <div className="page-container settings">
      {/* title left, language switch top right */}
      <header className="settings-head">
        <h1 className="page-title">{t("settings.title")}</h1>
        <LanguageSwitch />
      </header>

      <Section title={t("settings.theme")}>
        <div role="radiogroup" aria-label={t("settings.theme")} className="settings-card theme-groups">
          {groups.map((g) => (
            <div key={g.label}>
              <span className="settings-label">{g.label}</span>
              <div className="theme-grid">
                {g.list.map((th) => (
                  <ThemeTile
                    key={th}
                    t={th}
                    label={t(`theme.${th}`)}
                    active={th === theme}
                    onPick={() => setTheme(th)}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title={t("settings.display")}>
        {supported ? (
          <button
            type="button"
            role="switch"
            aria-checked={fullscreen}
            className="settings-card settings-switch"
            onClick={toggleFullscreen}
          >
            <span className="settings-switch-icon">{fullscreen ? <FiMinimize /> : <FiMaximize />}</span>
            <span className="settings-switch-text">
              {t("settings.fullscreen")}
              <small>{t("settings.fullscreenHint")}</small>
            </span>
            <span className="settings-knob" />
          </button>
        ) : (
          <p className="settings-card page-text">{t("settings.fullscreenUnsupported")}</p>
        )}
      </Section>

      <Section title={t("settings.pins")}>
        <ul className="settings-card settings-rows pin-rows">
          {PINS.map(({ type, icon }) => (
            <li key={type}>
              <span className={`pin pin-${type}`}>{icon}</span>
              <span>
                <b>{t(`type.${type}`)}</b> — {t(`settings.pin.${type}`)}
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title={t("settings.shortcuts")} className="settings-shortcuts">
        <ul className="settings-card settings-rows">
          {SHORTCUTS.map((s) => (
            <li key={s.action}>
              <span>{t(s.action)}</span>
              <span className="shortcut-keys">
                {s.keys.map((k) => (
                  <kbd key={k}>{k}</kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
        <p className="settings-note">{t("settings.shortcutsHint")}</p>
      </Section>

      <Section title={t("settings.tips")}>
        <ol className="settings-card settings-rows tip-list">
          {TIPS.map((key) => (
            <li key={key}>{t(key)}</li>
          ))}
        </ol>
      </Section>

      <Section title={t("settings.data")}>
        <div className="settings-card settings-data">
          <p className="page-text">
            {before}
            <code>public/data/places.csv</code>
            {middle}
            <code>type,name,lat,lng,image</code>
            {end}
          </p>
          <pre className="settings-code">{`python scripts/places.py add "Tokyo, Japan" 35.68,139.76 --type planned --image https://…
python scripts/places.py list`}</pre>
        </div>
      </Section>
    </div>
  );
}
