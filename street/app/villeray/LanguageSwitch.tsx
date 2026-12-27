import { setLanguage } from "./locale";
import { useText } from "./language";
import s from "./language.module.css";

export default function LanguageSwitch() {
  const t = useText();
  return (
    <button type="button" className={s.language} lang={t("en", "fr")} onClick={() => setLanguage(t("en" as const, "fr" as const))}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" aria-hidden>
        <circle cx="12" cy="12" r="9.6" />
        <ellipse cx="12" cy="12" rx="4.2" ry="9.6" />
        <path d="M2.4 12h19.2" />
      </svg>
      {t("English", "Français")}
    </button>
  );
}
