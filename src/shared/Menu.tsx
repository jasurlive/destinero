import { useCallback, useState, type ReactNode } from "react";
import { NavLink, useNavigate } from "react-router";
import { FiChevronLeft, FiChevronRight, FiMapPin, FiSearch, FiList, FiSettings } from "react-icons/fi";
import "../css/menu.css";
import { useTheme } from "../hooks/useTheme";
import { useShortcuts } from "../hooks/useShortcuts";
import { useLocale } from "../hooks/useLocale";
import { THEME_ICONS } from "./ThemeIcons";
import MenuSearch from "./MenuSearch";

export type MenuItem = {
  label: string;
  icon: ReactNode;
  href?: string;
  onClick?: () => void;
  mobile?: boolean; // shown in the phone bar
  bottom?: boolean; // pinned to the bottom of the sidebar on desktop, keep these last
  shortcut?: string; // fixed key instead of the next number (Settings is always 0)
  id?: string;
  pressed?: boolean;
};

// page item -> its key: a fixed `shortcut`, else 1..9 counting only pages without one
const shortcutKeys = (items: MenuItem[]) => {
  let n = 0;
  return items.map((item) => (!item.href ? null : (item.shortcut ?? (++n <= 9 ? String(n) : null))));
};

export default function Menu() {
  const { nextTheme, toggleTheme } = useTheme();
  const { t } = useLocale();
  const navigate = useNavigate();

  const [searching, setSearching] = useState(false);
  const closeSearch = useCallback(() => setSearching(false), []);

  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem("menu-collapsed") !== "false";
    } catch {
      return true;
    }
  });

  const toggleMenu = () => {
    setCollapsed((value) => {
      try {
        localStorage.setItem("menu-collapsed", String(!value));
      } catch {}
      return !value;
    });
  };

  // add a page: an item here + a <Route> in app/App.tsx
  const items: MenuItem[] = [
    { label: t("menu.map"), icon: <FiMapPin />, href: "/", mobile: true },
    {
      label: t("menu.search"),
      icon: <FiSearch />,
      onClick: () => setSearching((v) => !v),
      mobile: true,
      id: "menu-search-button",
      pressed: searching,
    },
    { label: t("menu.places"), icon: <FiList />, href: "/places", mobile: true },
    {
      // shows the theme you'll switch to (ctrl+j cycles too)
      label: t("menu.themeNext", { theme: t(`theme.${nextTheme}`) }),
      icon: THEME_ICONS[nextTheme],
      onClick: toggleTheme,
      mobile: true,
      bottom: true,
    },
    { label: t("menu.settings"), icon: <FiSettings />, href: "/settings", mobile: true, bottom: true, shortcut: "0" },
  ];

  // global shortcuts, listed on the Settings page: keep both in sync
  const keys = shortcutKeys(items);
  const goTo = Object.fromEntries(
    items.flatMap((item, i) => (keys[i] && item.href ? [[keys[i], () => navigate(item.href!)]] : [])),
  );
  useShortcuts({
    "ctrl+j": toggleTheme,
    "ctrl+k": () => setSearching(true),
    "/": () => setSearching(true),
    "`": toggleMenu,
    ...goTo,
  });

  return (
    <>
      {searching && <MenuSearch onClose={closeSearch} />}
      <nav className={`menu ${collapsed ? "menu-collapsed" : ""}`}>
        <button
          type="button"
          className="menu-toggle"
          onClick={toggleMenu}
          aria-label={t("menu.toggle")}
          title={t("menu.toggle")}
        >
          {collapsed ? <FiChevronRight /> : <FiChevronLeft />}
        </button>

        {items.map((item, index) => {
          const key = keys[index];
          const className = [
            "menu-item",
            item.mobile ? "menu-mobile-visible" : "menu-desktop-only",
            item.bottom && "menu-bottom",
            item.pressed && "is-pressed",
          ]
            .filter(Boolean)
            .join(" ");

          const content = (
            <>
              <span className="menu-icon">{item.icon}</span>
              <span className="menu-label">{item.label}</span>
              {key && <kbd className="menu-key" aria-hidden="true">{key}</kbd>}
            </>
          );

          return item.onClick ? (
            <button
              key={item.id ?? index}
              id={item.id}
              type="button"
              className={className}
              aria-pressed={item.pressed}
              onClick={item.onClick}
              title={item.label}
            >
              {content}
            </button>
          ) : item.href ? (
            // NavLink adds .active on the current page; `end` so "/" isn't active everywhere
            <NavLink
              key={item.href}
              to={item.href}
              end={item.href === "/"}
              className={className}
              title={key ? `${item.label} (${key})` : item.label}
              aria-keyshortcuts={key ?? undefined}
            >
              {content}
            </NavLink>
          ) : null;
        })}
      </nav>
    </>
  );
}
