import { Link } from "react-router";
import { useLocale } from "../hooks/useLocale";

export default function NotFound() {
  const { t } = useLocale();

  return (
    <div className="page-container page-center">
      <p className="page-code">404</p>
      <h1 className="page-title">{t("notFound.title")}</h1>
      <p className="page-text">{t("notFound.text")}</p>
      <Link to="/" className="page-button">
        {t("notFound.back")}
      </Link>
    </div>
  );
}
