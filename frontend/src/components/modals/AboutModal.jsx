/** App information: license, data sources and trademark disclaimer. */
export default function AboutModal({ onClose }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal about-modal" onClick={(event) => event.stopPropagation()} role="dialog" aria-labelledby="about-title">
        <img src="/logo.jpg" alt="" className="about-logo" />
        <h3 id="about-title">Grideko</h3>
        <p>Progetta i raccoglitori delle tue carte collezionabili. Tutti i dati restano sul tuo computer.</p>
        <p>
          Dati e immagini delle carte provengono da servizi pubblici gratuiti: TCGdex (dati CC BY-SA 4.0),
          Scryfall e YGOPRODeck. La rete viene usata solo quando cerchi carte o aggiorni i prezzi.
        </p>
        <p className="about-disclaimer">
          Grideko è un progetto indipendente e non è affiliato, sponsorizzato o approvato da The Pokémon Company,
          Nintendo, Creatures, GAME FREAK, Wizards of the Coast, Konami o Cardmarket. Nomi, immagini delle carte e
          marchi appartengono ai rispettivi titolari.
        </p>
        <p className="about-disclaimer">Software open source con licenza MIT.</p>
        <div className="modal-actions">
          <button type="button" className="btn btn-accent" onClick={onClose}>Chiudi</button>
        </div>
      </div>
    </div>
  );
}
