# OpenHealth

## Formulare der React-App in `web/src`

- Verwende für neue Eingabeformulare **React Hook Form mit Zod** und
  `zodResolver` aus `@hookform/resolvers/zod`. Stelle bestehende Formulare
  schrittweise um, wenn du ihre Eingabe- oder Validierungslogik bearbeitest.
- Nutze `FormField` aus `web/src/components/form-field.tsx` für beschriftete
  Standardfelder. Verwende `useFieldArray` für wiederholbare Gruppen und
  `useFormDialog` für den Schutz ungespeicherter Dialogeingaben.
- Behalte die deklarativen Modulmanifeste und die eigenständige Prüfung auf
  dem Server bei. Teile passende Zod-Regeln über `shared/`.
- Siehe [Formulare entwickeln](docs/entwicklung.md#formulare-entwickeln) für
  Beispiele und Tests. Verwende ausschließlich synthetische Testdaten.
