/**
 * Tableaux `.table-cards` : sur mobile chaque ligne devient une carte (cf. tables.scss).
 * Recopie le texte de chaque <th> dans `data-label` des <td> de la même colonne,
 * pour que le CSS puisse l'afficher devant la valeur. Observe le DOM : les lignes
 * chargées ou filtrées après coup sont étiquetées aussi.
 */
function labelTable(table) {
  const headers = [...table.querySelectorAll("thead th")].map((th) => th.textContent.trim());
  if (!headers.length) return;
  for (const row of table.querySelectorAll("tbody tr")) {
    let col = 0;
    for (const cell of row.cells) {
      const label = cell.colSpan > 1 ? "" : headers[col] ?? "";
      if (cell.dataset.label !== label) cell.dataset.label = label;
      col += cell.colSpan;
    }
  }
}

export function initCardTables() {
  let scheduled = false;
  const run = () => {
    scheduled = false;
    document.querySelectorAll("table.table-cards").forEach(labelTable);
  };
  new MutationObserver(() => {
    if (!scheduled) {
      scheduled = true;
      requestAnimationFrame(run);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
}
