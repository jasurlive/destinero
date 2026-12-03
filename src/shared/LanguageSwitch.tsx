import Flag from "react-flagkit";
import "../css/switches.css";
import { useLocale } from "../hooks/useLocale";
import { LOCALES, LOCALE_CODES } from "../locales";

// flag + code per language (locales/index.ts); saved in this browser
export default function LanguageSwitch() {
  const { locale, setLocale, t } = useLocale();
  return (
    <div role="radiogroup" aria-label={t("settings.language")} className="lang-list">
      {LOCALE_CODES.map((code) => {
        const { name, flag } = LOCALES[code];
        return (
          <button
            key={code}
            type="button"
            role="radio"
            aria-checked={code === locale}
            lang={code}
            aria-label={name}
            title={name}
            className="lang-option"
            onClick={() => setLocale(code)}
          >
            <Flag className="flag" country={flag} size={18} />
            <span>{code.toUpperCase()}</span>
          </button>
        );
      })}
    </div>
  );
}
