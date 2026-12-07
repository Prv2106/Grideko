import { useEffect, useState } from "react";
import { IconPlus, IconSearch } from "../icons.jsx";
import { onlineKey } from "../../utils/cards.js";
import { t } from "../../i18n/index.js";

// Mirrors backend/src/providers.js: game id, display name, data source and languages.
export const GAMES = [
  { value: "pokemon", label: "Pokémon", source: "TCGdex", languages: ["it", "en", "ja", "zh-cn"] },
  { value: "mtg", label: "Magic: The Gathering", source: "Scryfall", languages: ["en", "it", "fr", "de", "ja"] },
  { value: "yugioh", label: "Yu-Gi-Oh!", source: "YGOPRODeck", languages: ["en", "it", "fr", "de"] },
];

/** Online card search dialog over the public card databases. */
export default function SearchModal({
  query,
  game,
  language,
  results,
  loading,
  error,
  notice,
  downloadingIds,
  addedCardIds,
  onQueryChange,
  onGameChange,
  onLanguageChange,
  onSearch,
  loadSets,
  onClose,
  onAdd,
  // Special modes (link an existing card, fill a pocket): own title and action, above other dialogs.
  title = null,
  actionLabel = (card) => t("search.addToLibrary", { name: card.name }),
}) {
  const current = GAMES.find((item) => item.value === game);
  const [sets, setSets] = useState([]);
  const [setsError, setSetsError] = useState("");
  const [setText, setSetText] = useState("");
  const [number, setNumber] = useState("");
  const [formError, setFormError] = useState("");

  // Set ids and names depend on game and language: reload and clear the choice.
  useEffect(() => {
    let active = true;
    setSets([]);
    setSetText("");
    setSetsError("");
    loadSets(game, language).then(
      (payload) => { if (active) setSets(payload.data); },
      (failure) => { if (active) setSetsError(t("search.setsUnavailable", { message: failure.message })); }
    );
    return () => { active = false; };
  }, [game, language, loadSets]);

  function submit(event) {
    event.preventDefault();
    const wanted = setText.trim().toLowerCase();
    const set = wanted ? sets.find((item) => item.name.toLowerCase() === wanted || item.id.toLowerCase() === wanted) : null;
    if (wanted && !set) {
      setFormError(t("search.setNotFound"));
      return;
    }
    setFormError("");
    onSearch({ set: set?.id ?? "", number: number.trim() });
  }

  const canSearch = !loading && (query.trim() || setText.trim());
  return (
    <div className="glass-backdrop" style={title ? { zIndex: 1200 } : undefined} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="glass-modal" role="dialog" aria-modal="true" aria-label={title ?? t("search.title")}>
        <div className="glass-header">
          <h2>{title ?? t("search.title")}</h2>
          <button className="glass-close-btn" onClick={onClose} title={t("common.close")} aria-label={t("common.close")}>&times;</button>
        </div>

        <form className="search-form" onSubmit={submit}>
          <div className="glass-search-bar">
            <input
              type="text"
              className="glass-search-input"
              placeholder={t("search.placeholder")}
              aria-label={t("search.cardName")}
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              disabled={loading}
              autoFocus
            />
            <button type="submit" className="glass-search-btn" disabled={!canSearch} title={t("search.submit")} aria-label={t("search.submit")}>
              {loading ? <div className="online-card-spinner" style={{ width: 14, height: 14 }} /> : <IconSearch />}
            </button>
          </div>
          <div className="search-filters">
            <select
              className="library-folder-select"
              value={game}
              onChange={(event) => {
                const next = GAMES.find((item) => item.value === event.target.value);
                onGameChange(next.value, next.languages.includes(language) ? language : next.languages[0]);
              }}
              disabled={loading}
              title={t("search.game")}
            >
              {GAMES.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>
            <select
              className="library-folder-select"
              value={language}
              onChange={(event) => onLanguageChange(event.target.value)}
              disabled={loading}
              title={t("search.language")}
            >
              {current.languages.map((code) => (
                <option key={code} value={code}>{t(`lang.${code.toUpperCase()}`)}</option>
              ))}
            </select>
            <input
              type="text"
              className="library-folder-select search-set-input"
              list="search-set-options"
              placeholder={sets.length ? t("search.setCount", { count: sets.length }) : t("search.set")}
              aria-label={t("search.set")}
              value={setText}
              onChange={(event) => setSetText(event.target.value)}
              disabled={loading}
            />
            <datalist id="search-set-options">
              {sets.map((item) => <option key={item.id} value={item.name}>{item.id}</option>)}
            </datalist>
            <input
              type="text"
              className="library-folder-select search-number-input"
              placeholder={t("search.numberShort")}
              aria-label={t("search.number")}
              value={number}
              onChange={(event) => setNumber(event.target.value)}
              disabled={loading}
            />
          </div>
        </form>

        {(formError || setsError) && <div className="glass-error">{formError || setsError}</div>}
        {error && <div className="glass-error">{error}</div>}
        {notice && <div className="search-notice" role="status">{notice}</div>}
        <div className="search-attribution">{t("search.attribution", { source: current.source })}</div>

        <div className="search-results-container">
          {loading && results.length === 0 ? (
            <div className="glass-loading">
              <div className="glass-spinner-large" />
              <div style={{ marginTop: "12px", fontSize: "14px" }}>{t("search.loading", { source: current.source })}</div>
            </div>
          ) : results.length > 0 ? (
            <div className="search-results-grid">
              {results.map((card) => {
                const isDownloading = downloadingIds.has(card.id);
                const isAdded = addedCardIds.has(onlineKey(card));
                return (
                  <div
                    key={card.id}
                    className="search-card-thumb"
                    onClick={() => { if (!isDownloading && !isAdded) onAdd(card); }}
                    style={{ cursor: isAdded ? "default" : isDownloading ? "wait" : "pointer" }}
                    title={isAdded ? t("search.alreadyAdded") : isDownloading ? t("search.downloading") : actionLabel(card)}
                  >
                    <div className="search-card-image-wrapper">
                      {card.imageUrl
                        ? <img src={card.imageUrl} alt={card.name} loading="lazy" />
                        : <div className="search-card-placeholder" role="img" aria-label={card.name}>{t("search.noImage")}</div>}
                      {isDownloading && (
                        <div className="search-card-overlay active">
                          <div className="online-card-spinner" />
                        </div>
                      )}
                      {!isDownloading && !isAdded && (
                        <div className="search-card-overlay">
                          <IconPlus />
                        </div>
                      )}
                      {isAdded && <div className="search-card-added-badge">✓ {t("search.added")}</div>}
                    </div>
                    <div className="search-card-info">
                      <div className="search-card-name">{card.name}</div>
                      <div className="search-card-meta">
                        {card.set} • {card.number}
                        {card.language && (
                          <span
                            style={{
                              marginLeft: "8px",
                              fontSize: "11px",
                              background: "var(--bg-hover)",
                              padding: "2px 6px",
                              borderRadius: "4px",
                              color: "var(--text-2)",
                              fontWeight: "600",
                              border: "1px solid var(--line)",
                            }}
                          >
                            {card.language}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            !loading && (
              <div className="search-empty">
                <IconSearch style={{ width: 48, height: 48, marginBottom: "12px", color: "var(--text-3)" }} />
                <p>{t("search.empty")}</p>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
