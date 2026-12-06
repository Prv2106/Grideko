import { t } from "../i18n/index.js";
// Small shared controls used by the library panel, library dialog and card editor.

export function FolderOptions({ folders, allLabel = t("library.allCards") }) {
  return (
    <>
      {allLabel && <option value="all">{allLabel}</option>}
      <option value="none">{t("library.noFolder")}</option>
      {folders.map((folder) => (
        <option key={folder.id} value={folder.id}>{folder.name}</option>
      ))}
    </>
  );
}

export function SortSelect({ value, onChange, className }) {
  return (
    <select className={className} value={value} onChange={(event) => onChange(event.target.value)} title={t("sort.label")} aria-label={t("sort.label")}>
      <option value="recent">{t("sort.recent")}</option>
      <option value="name">{t("sort.name")}</option>
      <option value="priceDesc">{t("sort.priceDesc")}</option>
      <option value="priceAsc">{t("sort.priceAsc")}</option>
    </select>
  );
}
