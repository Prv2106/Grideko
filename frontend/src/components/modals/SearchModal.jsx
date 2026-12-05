import { IconPlus, IconSearch } from "../icons.jsx";

const LANGUAGE_LABELS = {
  it: "Italiano", en: "Inglese", ja: "Giapponese", "zh-cn": "Cinese", fr: "Francese", de: "Tedesco",
};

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
  downloadingIds,
  addedCardIds,
  onQueryChange,
  onGameChange,
  onLanguageChange,
  onSearch,
  onClose,
  onAdd,
  linkingName = null,
}) {
  const current = GAMES.find((item) => item.value === game);
  return (
    <div className="liquid-glass-backdrop" style={linkingName ? { zIndex: 1200 } : undefined} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="liquid-glass-modal">
        <div className="liquid-glass-header">
          <h2>{linkingName ? `Collega "${linkingName}" a una carta online` : "Cerca Carte Online"}</h2>
          <button className="liquid-glass-close-btn" onClick={onClose} title="Chiudi">&times;</button>
        </div>

        <div className="liquid-glass-search-wrapper" style={{ display: "flex", gap: "8px" }}>
          <form className="liquid-glass-search-bar" onSubmit={onSearch} style={{ flex: 1 }}>
            <input
              type="text"
              className="liquid-glass-search-input"
              placeholder="Nome della carta..."
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              disabled={loading}
              autoFocus
            />
            <button
              type="submit"
              className="liquid-glass-search-btn"
              disabled={loading || !query.trim()}
              title="Cerca"
            >
              {loading ? <div className="online-card-spinner" style={{ width: 14, height: 14 }} /> : <IconSearch />}
            </button>
          </form>
          <select
            className="library-folder-select"
            value={game}
            onChange={(event) => {
              const next = GAMES.find((item) => item.value === event.target.value);
              onGameChange(next.value, next.languages.includes(language) ? language : next.languages[0]);
            }}
            disabled={loading}
            title="Gioco"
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
            title="Lingua di ricerca"
          >
            {current.languages.map((code) => (
              <option key={code} value={code}>{LANGUAGE_LABELS[code]}</option>
            ))}
          </select>
        </div>

        {error && <div className="liquid-glass-error">{error}</div>}
        <div className="search-attribution">Dati e immagini: {current.source}. Grideko non è affiliato ai titolari dei marchi.</div>

        <div className="liquid-results-container">
          {loading && results.length === 0 ? (
            <div className="liquid-glass-loading">
              <div className="liquid-glass-spinner-large" />
              <div style={{ marginTop: "12px", fontSize: "14px" }}>Ricerca in corso su {current.source}...</div>
            </div>
          ) : results.length > 0 ? (
            <div className="liquid-results-grid">
              {results.map((card) => {
                const isDownloading = downloadingIds.has(card.id);
                const isAdded = addedCardIds.has(card.id);
                return (
                  <div
                    key={card.id}
                    className="liquid-card-thumb"
                    onClick={() => { if (!isDownloading && !isAdded) onAdd(card); }}
                    style={{ cursor: isAdded ? "default" : isDownloading ? "wait" : "pointer" }}
                    title={isAdded ? "Già aggiunta alla libreria" : isDownloading ? "Download in corso..." : linkingName ? `Collega a ${card.name}` : `Aggiungi ${card.name} alla libreria`}
                  >
                    <div className="liquid-card-image-wrapper">
                      <img src={card.imageUrl} alt={card.name} loading="lazy" />
                      {isDownloading && (
                        <div className="liquid-card-overlay active">
                          <div className="online-card-spinner" />
                        </div>
                      )}
                      {!isDownloading && !isAdded && (
                        <div className="liquid-card-overlay">
                          <IconPlus />
                        </div>
                      )}
                      {isAdded && <div className="liquid-card-added-badge">✓ Aggiunta</div>}
                    </div>
                    <div className="liquid-card-info">
                      <div className="liquid-card-name">{card.name}</div>
                      <div className="liquid-card-meta">
                        {card.set} • {card.number}
                        {card.language && (
                          <span
                            style={{
                              marginLeft: "8px",
                              fontSize: "9px",
                              background: "rgba(255,255,255,0.08)",
                              padding: "2px 6px",
                              borderRadius: "4px",
                              color: "var(--text-2)",
                              fontWeight: "600",
                              border: "1px solid rgba(255,255,255,0.06)",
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
              <div className="liquid-empty-state">
                <IconSearch style={{ width: 48, height: 48, marginBottom: "12px", color: "var(--text-3)" }} />
                <p>Scrivi il nome di una carta per cercarla. Le immagini vengono salvate solo sul tuo computer, per uso personale.</p>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
