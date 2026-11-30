// Findet alle Widgets automatisch: jeder Ordner in src/widgets/ mit einer
// index.js, die { type, title, component } exportiert.
//
// Neues Widget: Ordner anlegen, index.js + Komponente schreiben und in
// config/dashboard.json mit seinem "type" eintragen. Fertig.

const modules = import.meta.glob('./*/index.js', { eager: true })

export const widgetTypes = Object.fromEntries(
  Object.values(modules).map((m) => [m.default.type, m.default]),
)
