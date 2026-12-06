# Arbeitspakete

Jedes Paket ist so geschnitten, dass ein Agent es eigenständig erledigen kann: klarer Bereich,
klare Abnahme. Vor dem Start [ARCHITEKTUR.md](ARCHITEKTUR.md) und [REGELN.md](REGELN.md) lesen;
die Arbeitsweise steht in [`CLAUDE.md`](../CLAUDE.md). Langfristige Themen ohne Paket stehen
im [Backlog](BACKLOG.md).

**Für alle Pakete gilt als Abnahme zusätzlich:** `npm run check` und `npm run build` laufen sauber
durch, neue Logik hat Tests, betroffene Doku ist angepasst.

Pakete mit gleichem Buchstaben berühren meist dieselben Dateien und sollten nacheinander laufen.
Pakete verschiedener Buchstaben können parallel laufen, sofern keine Abhängigkeit genannt ist.

## Reihenfolge

| Stufe | Ziel                      | Pakete                             |
| ----- | ------------------------- | ---------------------------------- |
| 1     | Mit Freunden gut spielbar | D1, D2, D3, K1, N1, N2, U2, B1, I1 |
| 2     | Komfort und Tischregeln   | D4, K2, N3, N4, U4, U5, I2         |
| 3     | Ausbau                    | K3a–K3d, K4, K5, K6, B2            |
| 4     | Hausregeln                | H1, H2, H3, B3                     |
| 5     | Besser werden             | T1, T2                             |
| 6     | Stärkere Bots und Max     | T3, T4, B4, B5, B6, T5, T6, B7, T7 |

## Welches Modell für welches Paket

Grundsatz: **Opus ist der Standard.** Fable nur dort, wo eine Entscheidung das ganze Projekt
prägt und ein Fehler teuer wird. Sonnet für klar umrissene Pakete, bei denen der Weg feststeht.
Haiku für rein mechanische Handgriffe.

| Modell | Wofür                                                        | Pakete                                                                          |
| ------ | ------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| Fable  | Eingriffe in die Architektur; Entwurf vor der Umsetzung      | Entwurf K3/K5/Hausregeln (erledigt), Entwurf B6                                 |
| Opus   | Knifflige Logik, Gestaltung, Netz, alles mit Urteilsvermögen | D1–D4, K1, K3a, K3b, K4, K5, K6, N1, N2, N3, B1, B2, B3, B4, B5, B6, H2, T1, T2 |
| Sonnet | Klar beschriebene Umsetzung nach vorhandenem Muster          | K2, K3c, K3d, K7, N4, U2, U4, U5, I2, H1, H3, T3, T4, T5                        |
| Haiku  | Mechanisches ohne Entscheidungen                             | I1, I3                                                                          |

Hinweise dazu:

- **K3, K5 und Hausregeln in zwei Schritten:** Der Entwurf der Schnittstellen liegt vor
  ([entwurf-sonderspiele.md](entwurf-sonderspiele.md), mit Fable erstellt). Die Umsetzung machen
  Opus (Umbau, Ramsch, Hochzeit, Hawaii-Habicht) und Sonnet (Pakete, die nur noch ein Eintrag
  sind). So fällt der teure Teil klein aus.
- **Gestaltung (D-Pakete):** Opus. Wenn die Entwürfe aus D1 nicht überzeugen, D1 einmal mit Fable
  wiederholen – die Richtung ist die Entscheidung mit der größten Wirkung, die Umsetzung danach nicht.
- **Hochstufen statt vorsorglich teuer:** Scheitert ein Paket auf Sonnet (Abnahme nicht erreicht,
  dreht sich im Kreis), dasselbe Paket mit Opus neu starten, nicht nachbessern lassen.
- **Prüfen ist billiger als Bauen:** Ein Review der fertigen Änderung (`/code-review`) durch Opus
  lohnt sich bei Kern- und Netz-Paketen mehr als ein größeres Modell für die Umsetzung.

---

## K – Kern (`packages/core`)

### K1 · Zweistufige Ansage

Die Ansage läuft derzeit in einer Runde. Umsetzen wie am Tisch üblich: erst reihum „Ich würde“ /
„weiter“, danach nennen die Interessenten ihr Spiel; bei gleichem Rang hat der Frühere Vorrang.

- **Bereich:** `hand.ts` (Phase `bidding`, `Bid`, `legalContracts`), `view.ts`, Ansage-Dialog in
  `apps/web/src/ui/Table.tsx`, `packages/bots`.
- **Abnahme:** Tests für: Früherer behält bei Gleichstand; Überbieten; alle weiter. REGELN.md,
  Abschnitt „Ansage“ und Annahme 1 aktualisiert.

### K2 · Regeln am Tisch einstellbar (erledigt)

`RuleSet` vollständig aus der Lobby wählbar machen: erlaubte Spielarten, Tout, Tarif, Schwellen für
Laufende. Annahmen aus REGELN.md, die Geschmackssache sind, als Optionen abbilden.

- **Bereich:** `rules.ts`, `modes.ts` (Schwellen aus den Regeln lesen), Host-Option, Lobby.
- **Abhängigkeit:** N4 (Lobby-Einstellungen).
- **Abnahme:** Jede Option hat einen Test, der ihr Verhalten zeigt; Standard bleibt wie bisher.

### K3 · „Alle weiter“: Ramsch, Stock, Muss (in K3a–K3d geschnitten, erledigt)

Regeln: [REGELN.md](REGELN.md), „Varianten“. Schnittstellen:
[entwurf-sonderspiele.md](entwurf-sonderspiele.md). Die Pakete K3a–K3d, K5, H1–H3 und K4 berühren
alle den Kern und laufen **nacheinander** in der Reihenfolge aus §11 des Entwurfs. Die Annahmen
10–19 in REGELN.md hat Lukas am 11.11.2026 bestätigt; sie gelten als Regel. Jedes Paket erhöht
`PROTOCOL_VERSION` und `HOST_SNAPSHOT_VERSION`, wenn es Sicht, Zustand oder `RuleSet` ändert, und
streicht „(geplant)“ bzw. „noch nicht umgesetzt“ für seinen Teil in REGELN.md.

### K3a · Umbau des Kerns für Sonderspiele (ohne Verhaltensänderung) (erledigt)

Die sechs Erweiterungspunkte aus dem Entwurf einziehen, ohne dass sich ein Spiel anders verhält:
`BID_ORDER` statt `rank`; `parties`/`tariff`/`biddable` statt `alone`; `trumps(contract, trick)`
und `orderFor(contract, trick)`; `HandResult` in Stufen (`outcome`, `factors`, `payments`,
`potDelta`); `HandCarry` und `TableState.pot` (immer 0); Registry `ALL_PASSED` mit dem einen
Eintrag `zusammenwerfen`; `DEFAULT_RULES.contracts` ausdrücklich aufgezählt.

- **Modell:** Opus. Danach `/code-review`.
- **Bereich:** ganz `packages/core/src`, Anpassungen in `packages/net` (`snapshot.ts`),
  `packages/bots`, `apps/web` (`ResultDialog`, `BidDialog`, `LobbySettings`, `RulesSummary`).
- **Abhängigkeit:** K7 und U4 vorher zusammengeführt oder noch nicht begonnen (beide lesen
  `HandResult`).
- **Abnahme:** Alle bestehenden Tests grün; geändert werden dürfen in ihnen nur Feldnamen, keine
  erwarteten Werte. Neuer Test: 500 Zufallsspiele (fester Seed-Satz) ergeben dieselben `payments`
  wie eine vor dem Umbau erzeugte, eingecheckte Liste. `docs/ARCHITEKTUR.md` („So wird erweitert“,
  Tabelle der Dateien) beschreibt die neuen Erweiterungspunkte.

### K3b · Ramsch (erledigt)

`allPassed: 'ramsch'`: Spielart `ramsch` (nicht ansagbar, jeder für sich), `ramschOutcome` mit
Verlierer nach Augen, Durchmarsch ab 91 Augen, Jungfrau als Faktor; `RuleSet.ramsch`,
`tariff.ramsch`; Wahl in der Lobby; Ergebnis-Dialog für Ramsch; Bots spielen regelgerecht
(Augen vermeiden genügt).

- **Modell:** Opus (erstes Spiel ohne Ansager – trifft Sicht, Bots und Oberfläche).
- **Abhängigkeit:** K3a.
- **Abnahme:** Tests für: Verlierer zahlt an drei; jeder Gleichstands-Fall aus Annahme 10; eine und
  zwei Jungfrauen; Durchmarsch mit genau 91 und 90 Augen; beide Unteroptionen aus. Zufallsspiel-Test
  über Host mit vier Bots, in dem jedes Spiel „alle weiter“ beginnt. Summe der Zahlungen 0.

### K3c · Stock (erledigt)

`allPassed: 'stock'`: Einzahlung über `potDelta`, `TableState.pot`, Auszahlung an die Spielerpartei
des nächsten gewonnenen Spiels gleich welcher Art; `tariff.stock`; `TableView.pot`, Pott-Anzeige am
Tisch und im Ergebnis; Lobby.

- **Modell:** Sonnet.
- **Abhängigkeit:** K3a. K7: Spielprotokoll schreibt `HandCarry` mit.
- **Abnahme:** Tests für: Einzahlung; Pott wächst bei zweimal „alle weiter“; Auszahlung bei
  gewonnenem Sauspiel (geteilt) und Solo; Pott bleibt bei verlorenem Spiel; nach jedem Schritt
  `Summe(balances) + pot = 0`; Speicherstand mit Pott wird wiederhergestellt. Rückzahlung am Ende
  des Abends gehört zu U4 und ist dort vermerkt.

### K3d · Muss (erledigt)

`allPassed: 'muss'`: Besitzer des Eichel-Obers nennt ein Sauspiel (`auction.forced`), gelockerte
Ruf-Bedingung nur wenn gesperrt, Zusammenwerfen bei drei eigenen Säuen; Hinweis im Ansage-Dialog;
Bot nennt ein erlaubtes Sauspiel.

- **Modell:** Sonnet.
- **Abhängigkeit:** K3a.
- **Abnahme:** Tests für: normales Muss; gesperrt → Ruf ohne Farbkarte erlaubt, sonst nicht; drei
  Säue → zusammenwerfen; Rufsau-Regeln gelten für den Mitspieler unverändert.

### K4 · Kontra und Re

Optionale Tischregel `RuleSet.kontra`, Standard aus. Kontra durch einen Gegenspieler, solange die
erste Karte nicht liegt; darauf Re durch die Spielerpartei. Umsetzung als Aktion `double` und als
`Factor` in der Abrechnung (Entwurf §4 und §6). Legen und Bockrunden spielt Lukas' Runde nicht;
sie sind nicht Teil dieses Pakets – der Entwurf hält nur den Platz frei (`HandCarry.factor`).

- **Modell:** Opus.
- **Bereich:** `RuleSet`, `PlayerAction`, `HandState.doubling`, `scoring.ts`, Sicht, `host.ts`
  (`isWellFormed`), Knopf am Tisch, Bots (sagen vorerst nie Kontra).
- **Abhängigkeit:** K3a.
- **Abnahme:** Tests für: Kontra nur durch Gegenspieler und nur vor der ersten Karte; Re nur nach
  Kontra und nur durch die Spielerpartei; Verdopplung und Vervierfachung des Spielwerts, auch bei
  Tout; kein Kontra im Ramsch; Pott wird nicht verdoppelt.
- **Stand:** umgesetzt (November 2026). Tests in `packages/core/test/kontra.test.ts`,
  `packages/net/test/kontra.test.ts` und E2E „Kontra“; neue Annahmen 22–25 in `REGELN.md`
  (von Lukas am 12.11.2026 bestätigt). Der Ramsch-Fall ist bis K3b nur mit einem Spiel ohne Ansager nachgestellt.

### K5 · Hochzeit (Vorspiel-Hook)

Phase `prelude` und `PreludeDefinition` nach Entwurf §4; Spielart `hochzeit` mit `weddingPrelude(1)`
(Bedingung genau ein Trumpf, Angebot reihum, verdeckter Tausch, Partner bekannt, Abrechnung wie
Sauspiel); Wiederaufnahme der Ansage über `auction.yielded`, wenn keiner annimmt; Vorspiel-Dialog
am Tisch; Bots lehnen ab bzw. geben die niedrigsten Karten zurück.

- **Modell:** Opus.
- **Abhängigkeit:** K3a; sinnvoll nach K3b–K3d (dieselben Stellen in `applyBid`).
- **Abnahme:** Hochzeit vollständig spielbar (Kern, Host mit Bots, Oberfläche); bestehende
  Spielarten unverändert. Tests für: nur mit genau einem Trumpf ansagbar; Rang über Sauspiel, unter
  Bettel; Erster nimmt an; Rückgabe muss Nicht-Trumpf sein, wenn vorhanden; die Sichten der beiden
  Unbeteiligten verraten die getauschten Karten nicht; keiner nimmt an → verdrängter Sauspieler
  spielt; keiner nimmt an und niemand hat aufgegeben → Regel für „alle weiter“.
- **Stand:** umgesetzt (November 2026). Tests in `packages/core/test/hochzeit.test.ts`,
  `packages/net/test/hochzeit.test.ts` (Host mit Menschen und mit vier Bots, Speicherstand) und
  E2E „Hochzeit“ (`e2e/hochzeit.spec.ts`, feste Karten über `?seed=`). Neue Annahmen 26–30 in
  `REGELN.md` (von Lukas am 12.11.2026 bestätigt). Eigene Laufende-Schwelle `laufende.hochzeit` (Standard 3).
  H3 braucht nur noch den Eintrag mit `weddingPrelude(2)`.

### K6 · Kurzes Blatt und Dreier-Modus

`RuleSet.deck = 'kurz'` und `players = 3` durchgängig unterstützen (Kern ist parametrisiert, aber
ungetestet). Zu klären: welche Spielarten zu dritt, Sie mit kurzer Karte, Tischanordnung.

- **Bereich:** Kern-Tests, `scoring.ts` (Sie), `ui/Table.tsx` (Positionen), Lobby.
- **Abnahme:** Zufallsspiel-Test (wie in `hand.test.ts`) für kurz/4 und kurz/3.
- **Stand:** umgesetzt. Regeln in `docs/REGELN.md` („Kurze Karte und Dreier“, Annahmen 50–59, bitte
  prüfen), Aufbau in `docs/ARCHITEKTUR.md` („Kurze Karte und Dreier“). Zufallsspiele im Kern
  (`core/test/dreier.test.ts`) und über den Host mit Heuristik-Bots für lang/4, kurz/4 und kurz/3
  (`net/test/dreier.test.ts`), E2E `e2e/dreier.spec.ts`; Bilder `docs/bilder/tisch/dreier-*.png`.
  Offen beim Zusammenführen mit H2: im Eintrag `hawaii` `handSize: 8` setzen (Annahme 58).

### K7 · Spielprotokoll

Jedes Spiel als Seed + Aktionsliste festhalten; daraus Wiederholung und „letzte Spiele“-Liste.

- **Abnahme:** `replay(protokoll)` ergibt denselben Endzustand; Test dafür.
- **Stand:** umgesetzt (siehe `docs/ARCHITEKTUR.md`, „Spielprotokoll“); die Anzeige baut U4.

### K8 · Regelsatz „Turnier (SCB 2025)“

Das offizielle Regelwerk als wählbare Voreinstellung neben dem bisherigen Standard, der Standard
bleibt. Quelle: Regelnotiz des Forschungsprojekts (`Schafkopf_Paper/notizen/regelwerk.md`,
maßgeblich die SCB-Turnierordnung Oktober 2025, bei Lücken Schafkopfschule 2024), dort Abschnitt
4.2 mit den Abweichungen A1–A13 der App. Jede Abweichung wird eine eigene Tischregel im `RuleSet`;
die Voreinstellung setzt sie nur zusammen. Regeln in [REGELN.md](REGELN.md), „Turnier (SCB 2025)“.

- **Modell:** Opus.
- **Bereich:** `rules.ts` (neue Felder, `TURNIER_RULES`, `parseRuleOptions` mit Rückfall auf den
  Standard für alte Speicherstände), `hand.ts` (Mindeststufen, Spritze), `scoring.ts` (Laufende,
  Tout-Faktor, unberechtigte Spritze), `table.ts` (gleicher Geber), Lobby (Auswahl des Regelsatzes),
  Anzeige in Punkten, Bots und Max (Ansage mit Mindeststufen, Spritze), `PROTOCOL_VERSION`.
- **Abnahme:** Tests für jede Abweichung A1–A12 einzeln (Kern) und für eine ganze Partie mit dem
  Regelsatz über den Host mit Bots; alle Bot-Stufen spielen mit `TURNIER_RULES` nur legale Züge;
  bisheriger Standard unverändert (bestehende Tests grün). Der Differentialtest des
  Forschungsprojekts (`Schafkopf_ML/difftest`, TS-Kern gegen den Rust-Kern mit offiziellen Regeln)
  läuft mit dem neuen Regelsatz ohne Abweichung.
- **Stand:** umgesetzt (06.12.2026), in `main` seit 06.12.2026.
  A1–A10 und A12 als Tischregeln (`contracts`, `tariff`, `laufendeZaehlen`, `einheit`,
  `toutFaktor`, `sie`, `kontra`, `kontraRegeln`, `mindeststufen`, `gleicherGeber`); A11 ist
  gleichwertig zum bisherigen Nennen einer höheren Spielart (Annahme 80), A13 war schon
  einstellbar. Tests: `core/test/turnier.test.ts` (jede Abweichung einzeln),
  `net/test/turnier.test.ts` (Lobby, Partien mit allen Bot-Stufen, Speicherstand),
  `bots/test/turnier.test.ts` (Ansage mit Mindeststufe, Ansagewert in Punkten), Regeltreue aller
  Stufen in `bots/test/strengthLegality.test.ts`. Annahmen 80–87 in `REGELN.md`, von Lukas noch
  zu bestätigen. `PROTOCOL_VERSION` 20, `HOST_SNAPSHOT_VERSION` 19.
  **Differentialtest** (06.12.2026): der vorhandene `difftest/run.sh` (ohne Spritze) gegen diesen
  Stand: 20 000 Spiele je Richtung, 0 Abweichungen. Dazu ein eigener Treiber mit
  `Rules::default()` des Rust-Kerns (mit Spritze) gegen `TURNIER_RULES`: 100 000 Deals,
  68 534 gespielte Partien, 58 635 Spritzen, 1 729 davon unberechtigt – 0 Abweichungen bei
  Meldung und Ansage (gleich), Steigern (Rust ⊆ App), Spritze-Berechtigten je Fenster, legalen
  Karten, Spielpunkten und unberechtigter Spritze. Der Treiber liegt nicht im Repo (Notizordner
  der Sitzungsgruppe, `k8-difftest-turnier/`); er gehört bei Gelegenheit nach
  `Schafkopf_ML/difftest`.
  **Lücken:** Bots sagen die Spritze nach denselben Schwellen wie Kontra (Annahme 71); das Risiko
  der unberechtigten Spritze und der Zeitpunkt nach der ersten Karte sind nicht eigens bewertet.
  Die Ansage-Tabellen (B4) schätzen Chancen je Blatt und Position, nicht die Wirkung der
  Mindeststufen auf spätere Melder. Die Lobby stellt die neuen Einzelregeln nur über den
  Regelsatz um, nicht einzeln. Der Knopf am Tisch heißt weiter „Kontra“. Tischpunkte und
  Reuegeld der Turnierordnung sind nicht umgesetzt.

---

## H – Hausregeln (`packages/core`, Lobby, Tisch)

Spielarten aus Lukas' Runde; Regeln in [REGELN.md](REGELN.md), „Hausregeln“. Alle sind einzeln in
`RuleSet.contracts` einschaltbar und standardmäßig aus. Es gilt der Vorspann von K3 (nacheinander,
Annahmen bestätigen, Versionen erhöhen). Weitere Hausregeln gibt es nicht (Lukas, 12.11.2026);
kämen doch welche, wäre jede ein Paket nach dem Muster von H1.

### H1 · Eisenbahner (erledigt)

Eintrag `eisenbahner` in `MODES` (Trümpfe: vier Zehner), Platz in `BID_ORDER` zwischen Bettel und
Geier, Laufende-Schwelle 2 in `RuleSet.laufende`, Bereich „Hausregeln“ in der Lobby, Texte.

- **Modell:** Sonnet.
- **Abhängigkeit:** K3a.
- **Abnahme:** Außer dem Eintrag, der Schwelle und Texten ändert sich im Kern nichts (zeigt, dass
  K3a trägt). Tests für: Zehner stechen in der Reihenfolge Eichel, Gras, Herz, Schellen und sind
  eigene Farbe beim Bedienen; Rang gegenüber Bettel und Geier im Zweikampf; Tout; Laufende ab 2;
  standardmäßig nicht ansagbar.
- **Stand:** umgesetzt. Im Kern nur der Eintrag in `CONTRACT_KINDS`/`MODES` (`modes.ts`) und die
  Schwelle in `RuleSet.laufende` (`rules.ts`, `LAUFENDE_KINDS`); `parseRuleOptions`, `bidValue`,
  Abrechnung und Stichlogik blieben unverändert. Außerhalb des Kerns: Lobby-Bereich „Hausregeln“,
  Texte, Schild-Buchstabe „10“, Bot bewertet ihn mit „nie ansagen“. `PROTOCOL_VERSION` 13,
  `HOST_SNAPSHOT_VERSION` 12 (nach K5). Tests: `packages/core/test/eisenbahner.test.ts`,
  Zufallsspiele über den Host in `packages/net/test/eisenbahner.test.ts`. Annahmen 31–32.

### H2 · Hawaii-Habicht (erledigt)

Eintrag `hawaii` mit `suitCount: 2`, `Contract.suit2`, Trumpfwechsel nach dem vierten Stich über
`trumps(contract, trick)`, Laufende nur über die Könige; zweiter Farbschritt im Ansage-Dialog;
Anzeige der gültigen Trumpffarbe und ihres Wechsels am Tisch; Hand-Sortierung folgt der gültigen
Farbe; Bots zählen Trümpfe je Stich richtig.

- **Modell:** Opus (Trumpfwechsel trifft jede Stelle, die eine Kartenordnung behält).
- **Abhängigkeit:** K3a.
- **Abnahme:** Tests für: beide Farben müssen verschieden sein; Bedienpflicht und Stichgewinner in
  Stich 4 nach der ersten, in Stich 5 nach der zweiten Farbe; Könige durchgehend höchste Trümpfe;
  Laufende zählen höchstens vier; Rang zwischen Geier und Farbwenz; Tout. Zufallsspiel-Test über
  Host mit Bots.
- **Stand:** umgesetzt. Kern: `Contract.suit2`, `ModeDefinition.suitCount`, Eintrag `hawaii` in
  `CONTRACT_KINDS`/`MODES` (zwischen Geier und Farbwenz, `laufendeTrumps` = Könige),
  `HAWAII_SWITCH_TRICK`, `trumpSuitFor`, `trumpsChange`; `allContracts` bildet die Farbpaare,
  `cleanCall`/`sameContract` kennen `suit2`; `RuleSet.laufende.hawaii` = 2. Bot-Gedächtnis merkt
  Fehlfarben als Karten (`Memory.absent`), damit sie den Wechsel überstehen; der Bot sagt ihn nicht
  an (B3). Oberfläche: zweiter Farbschritt im Ansage-Dialog, Spielschild mit gültiger Farbe und
  Wechsel, Tischleiste „Trumpf jetzt …“, Lobby-Text. `PROTOCOL_VERSION` 14,
  `HOST_SNAPSHOT_VERSION` 13. Tests: `packages/core/test/hawaii.test.ts`,
  `packages/net/test/hawaii.test.ts` (Zufallsspiele über den Host, Prüfung von `suit2`), Bot und
  Sortierung in `packages/bots/test`, `apps/web/src/ui/table/*.test.ts`, E2E
  `e2e/hawaii.spec.ts`. Annahmen 33–36.

### H3 · Arabische Hochzeit (erledigt)

Eintrag `arabischeHochzeit` mit `weddingPrelude(2)`: Bedingung genau zwei Trümpfe, Tausch von zwei
Karten, Rang zwischen Sauspiel und Hochzeit.

- **Modell:** Sonnet.
- **Abhängigkeit:** K5.
- **Abnahme:** Kein neuer Ablaufcode außer dem Parameter 2. Tests für: nur mit genau zwei Trümpfen;
  zwei Karten hin und zwei zurück; Hochzeit überbietet arabische Hochzeit; keiner nimmt an.
- **Stand:** umgesetzt. Kein neuer Ablaufcode: im Kern nur der Eintrag in `CONTRACT_KINDS`/`MODES`
  (`modes.ts`, `eligible` = genau zwei Trümpfe, `prelude: weddingPrelude(2)`) und die Schwelle in
  `RuleSet.laufende` (`rules.ts`, `LAUFENDE_KINDS`). Außerhalb des Kerns: Texte (Vorspiel-Dialog
  und Tischleiste nennen den Spielnamen und die Kartenzahl), Lobby-Checkbox unter „Hausregeln“,
  Bot bewertet sie mit „nie ansagen“. `PROTOCOL_VERSION` 14, `HOST_SNAPSHOT_VERSION` 13. Tests:
  `packages/core/test/arabischeHochzeit.test.ts`, Zufallsspiele über den Host in
  `packages/net/test/arabischeHochzeit.test.ts`, Bot-Rückgabe in `packages/net/test/hochzeit.test.ts`,
  E2E in `e2e/tisch.spec.ts`. Annahmen 40–42.

---

## N – Netz (`packages/net`)

### N1 · Verbindungsaufbau härten

Der Aufbau über öffentliche Nostr-Relays funktioniert, dauerte im Test aber teils über eine Minute.

Praxisbefund (Spielabend am 10.11.2026, 4 Spieler, 4 Runden): Das Spiel lief, aber beim Gastgeber
meldete Chrome wiederholt `Trystero: relay failure from wss://relay.layer.systems/ - rate-limited:
slow down, please`. Schon im ersten Test war dasselbe Relay gedrosselt und andere
(`nostr.robosats.org`, `relay.bullishbounty.com`) gar nicht erreichbar. Ursache klären: Wie viele
Nachrichten schickt Trystero pro Raum und Minute an jedes Relay (Ankündigungen, Wiederholungen,
weiter nach dem Verbindungsaufbau?), und lässt sich das senken – etwa die Signalisierung ruhen
lassen, sobald alle Plätze verbunden sind, und erst bei Verbindungsverlust wieder aufnehmen.

- Signalisierungs-Strategien von Trystero vergleichen (Nostr, BitTorrent, MQTT), ggf. eigene
  Relay-Liste; die schnellste und zuverlässigste wählen.
- Drosselnde oder tote Relays aus der Liste nehmen; Relay-Liste konfigurierbar machen. Der
  Gastgeber darf keine Drosselungsmeldungen mehr bekommen, solange der Tisch normal läuft.
- Verbindungsstatus in der Oberfläche (suche Tisch / verbunden / fehlgeschlagen), Zeitüberschreitung
  mit verständlicher Meldung.
- TURN-Fallback dokumentieren und konfigurierbar machen (`TrysteroOptions.turnConfig`).
- **Abnahme:** Messwerte (Zeit bis verbunden, 10 Versuche je Strategie) in der PR-Beschreibung;
  manuelle Probe über zwei verschiedene Netze (z. B. WLAN und Mobilfunk).
- **Stand:** umgesetzt (Relay-Liste, Pausieren, Statusanzeige, `VITE_TURN_CONFIG`); Messwerte in
  `docs/ARCHITEKTUR.md`. Offen: Probe über zwei verschiedene Netze.

### N2 · Tisch übersteht Neuladen des Gastgebers

`TableState` plus Platzzuordnung im Browser speichern und beim Neuladen wiederherstellen; Gäste
verbinden sich automatisch neu.

- **Bereich:** `host.ts` (Zustand exportieren/laden), `apps/web/src/connection.ts`.
- **Abnahme:** Test: Host aus gespeichertem Zustand erzeugen, Gast meldet sich mit alter `clientId`
  und sieht dieselbe Hand.

### N3 · Ausgefallene Mitspieler (erledigt)

Getrennte Spieler nach Wartezeit durch einen Bot vertreten lassen, bei Rückkehr wieder übernehmen.
Gastgeber kann Spieler vom Tisch nehmen.

- **Abnahme:** Tests mit Loopback: Trennen → Bot zieht → Wiederverbinden → Mensch zieht.
- **Stand:** Frist 30 s (`HostOptions.standInDelayMs`), Anzeige am Platz mit Restzeit,
  Gastgeber-Befehle `standInNow` und `replaceWithBot` (Protokoll 4; Speicherstand unverändert).

### N4 · Lobby-Funktionen

Platzwahl, Zuschauer, Tisch-Einstellungen (Regeln), Umbenennen. Admin-Befehle des Gastgebers
laufen direkt über `HostSession`, nicht über das Protokoll.

- **Abnahme:** Tests für Platzwechsel und Zuschauer; Protokolländerungen erhöhen
  `PROTOCOL_VERSION`.
- **Stand:** Platzwahl, Zuschauer, Umbenennen, Vom-Platz-Nehmen umgesetzt (Protokoll 3,
  Speicherstand 3). Tischregeln einstellen folgt mit K2; die Lobby hat dafür den Bereich
  „Einstellungen“.

### N5 · Tischcode schwerer zu erraten

Vom Testabend (12.11.2026): Die Tischcodes wirken leicht zu erraten. Stand: Der Code entsteht schon
kryptografisch zufällig (`crypto.getRandomValues` in `apps/web/src/connection.ts`), ist aber nur
6 Zeichen aus 31 lang (rund 30 Bit, etwa eine Milliarde Möglichkeiten) und durch `b % 31` leicht
ungleich verteilt. Wer einen Code errät, sitzt ohne Rückfrage am Tisch.

- **Modell:** Sonnet.
- **Umfang:** Code auf mindestens 10 Zeichen verlängern (rund 50 Bit) und ohne Modulo-Verzerrung
  ziehen (Rejection Sampling); lesbar in Gruppen anzeigen (z. B. `k7mq-x2pd-hn`). Alte, kurze Links
  dürfen ungültig werden. Prüfen, ob der Raumname bei den öffentlichen Relays im Klartext steht;
  falls ja, nur einen Hash davon verwenden. Optional: Der Gastgeber lässt neue Mitspieler erst nach
  Bestätigung an den Tisch (Einstellung in der Lobby).
- **Abnahme:** Test für Länge, Alphabet und Gleichverteilung des Codes; Einladungslink und E2E
  funktionieren weiter; ARCHITEKTUR.md beschreibt, was der Code schützt und was nicht.
- **Stand:** umgesetzt (November 2026). Code mit 10 Zeichen aus 31 (rund 49,5 Bit), Rejection
  Sampling, Anzeige `k7mq-x2pd-hn`, tolerante Eingabe; Code und Tests in `apps/web/src/roomCode.ts`
  und `roomCode.test.ts`, E2E in `e2e/tisch.spec.ts`. Alte, kurze Links zeigen eine Meldung
  („veraltet“). Der Raumname steht bei den Relays nicht im Klartext (siehe ARCHITEKTUR.md,
  „Tisch-Code“). Entscheidung ohne Rückfrage bei Lukas: Die optionale Einstellung „Neue
  Mitspieler bestätigen“ ist **nicht** umgesetzt, weil sie Protokoll, Host-Zustand und eine neue
  Lobby-Oberfläche berührt (Folgepaket N6).

### N6 · Neue Mitspieler bestätigen (Folgepaket zu N5)

Einstellung in der Lobby: Der Gastgeber lässt Unbekannte erst nach einem Klick an den Tisch.
Wer schon einen Platz hatte (gleiche `clientId`), kommt ohne Rückfrage zurück. Nötig sind ein
Wartezustand im Host (Beitritt angefragt, nicht zugelassen), eine Nachricht des Gastes
„warte auf Zusage“, Befehle zulassen/abweisen und eine Anzeige beim Gastgeber;
`PROTOCOL_VERSION` erhöhen, der Host validiert alles.

- **Modell:** Opus.
- **Abnahme:** Netz-Tests für zulassen, abweisen und Rückkehr eines bekannten Gastes; E2E mit
  zwei Tabs.
- **Stand:** umgesetzt (November 2026). Wartezustand, `admitJoin`/`rejectJoin`,
  `setRequireApproval` in `packages/net/src/host.ts`; Nachrichten `waiting`/`rejected`, Fehler
  `not_admitted` (`PROTOCOL_VERSION` 18, `HOST_SNAPSHOT_VERSION` 17 mit `requireApproval` und
  `known`). Netz-Tests in `packages/net/test/admission.test.ts` (zulassen, abweisen, Rückkehr,
  Neuladen des Gastgebers mit wartender Anfrage, Aktionen vor der Zusage), E2E in
  `e2e/beitritt.spec.ts`. Oberfläche: Einstellung in der Lobby, Wartebildschirm beim Gast,
  Anfrage-Zettel beim Gastgeber (`apps/web/src/ui/JoinRequests.tsx`). Entscheidungen ohne
  Rückfrage bei Lukas: „bekannt“ ist jede `clientId`, die schon einmal am Tisch war (auch als
  Zuschauer und vor dem Einschalten); Abweisungen gelten bis zum Neuladen des Gastgebers; Anfragen
  werden nicht gespeichert, Wartende fragen nach dem Neuladen neu an; im laufenden Spiel kommt
  ein Zugelassener als Zuschauer dazu; Ausschalten lässt alle Wartenden herein. Details in
  ARCHITEKTUR.md, „Neue Mitspieler bestätigen“.

---

## D – Gestaltung (`apps/web`)

Das jetzige Aussehen ist ein Platzhalter und wird grundlegend überarbeitet. **Lukas entscheidet
über die Gestaltung.** Jedes D-Paket hat deshalb feste Haltepunkte: Der Agent legt etwas zum
Anschauen vor, wartet auf die Entscheidung und baut erst dann weiter. Ohne Freigabe wird kein
D-Paket abgeschlossen. Die Pakete laufen nacheinander und in einer Sitzung mit Lukas, nicht
unbeaufsichtigt im Hintergrund.

### D1 · Gestaltungsrichtung finden

Drei deutlich verschiedene Richtungen für den Spieltisch als klickbare Entwürfe (statisches HTML,
kein Umbau der App), jeweils Handy hochkant und Desktop, in den Zuständen Ansage, laufender Stich
und Ergebnis. Vorher mit Lukas klären: Stimmung (Wirtshaus/traditionell, modern-schlicht,
verspielt …), Vorbilder, was auf keinen Fall.

- **Haltepunkt 1:** Fragen zur Richtung, bevor etwas gezeichnet wird.
- **Haltepunkt 2:** Lukas wählt eine Richtung oder mischt; eine Überarbeitungsrunde ist eingeplant.
- **Abnahme:** Gewählte Richtung mit Begründung und Bildern in `docs/DESIGN.md`.

### D2 · Gestaltungsgrundlagen

Aus der gewählten Richtung ein kleines System: Farben, Schrift, Abstände, Schatten als
CSS-Variablen; Grundbausteine (Schaltfläche, Feld, Tafel, Dialog, Karte, Spielerplatz) auf einer
Musterseite. Hell/Dunkel entscheiden.

- **Bereich:** `apps/web/src/styles/`, Musterseite, `docs/DESIGN.md`.
- **Haltepunkt:** Lukas gibt die Musterseite frei.
- **Abnahme:** Keine festen Farb- oder Größenwerte mehr außerhalb der Variablen; Kontraste
  ausreichend (WCAG AA).

### D3 · Spieltisch umsetzen

Den Tisch nach D1/D2 bauen: Hand als Fächer, Stich mittig, Stich bleibt kurz liegen und wandert zum
Gewinner, letzter Stich einsehbar; klar erkennbar, wer dran ist, wer gibt, was gespielt wird und
wer zusammenspielt. Handy hochkant und quer, Desktop. Ansage-Dialog, der den Tisch nicht verdeckt:
erst Spielart, dann Farbe, Tout als Schalter (nach K1 an die zweistufige Ansage anpassen).

- **Bereich:** `apps/web/src/ui/Table.tsx`, `CardView.tsx`, Stile. Kern und Netz bleiben unberührt.
- **Haltepunkte:** Nach dem Layout (ohne Bewegung) und nach den Animationen je eine Vorlage mit
  Bildschirmfotos.
- **Abnahme:** Bildschirmfotos für 360×740, 740×360 und 1440×900; per Tastatur bedienbar;
  `prefers-reduced-motion` beachtet; Freigabe durch Lukas.

### D4 · Start, Lobby, Ergebnis

Die übrigen Ansichten im selben Stil: Startbildschirm, Lobby mit Einladung, Verbindungsstatus,
Ergebnis-Dialog, Fehlermeldungen.

- **Abhängigkeit:** D2; sinnvoll nach N1 (Statusanzeige) und N4 (Lobby-Funktionen).
- **Haltepunkt:** Vorlage mit Bildschirmfotos, Freigabe durch Lukas.

---

## U – Oberfläche (`apps/web`)

### U2 · Bayerisches Kartenbild

Gezeichnete Karten als weiteres `CardTheme`. **Lizenz zuerst klären** – nur gemeinfreie oder
passend lizenzierte Vorlagen (z. B. von Wikimedia Commons) oder selbst gezeichnete SVGs; Quelle und
Lizenz in `apps/web/src/assets/LIZENZEN.md` festhalten. Theme-Auswahl in den Einstellungen.
Lukas wählt die Vorlage aus zwei bis drei Vorschlägen, bevor alle 32 Karten gebaut werden.

- **Abnahme:** Alle 32 Karten vorhanden und bei 44 px Breite noch unterscheidbar.

### U4 · Abrechnung und Verlauf

Ergebnis verständlich aufschlüsseln (Grundtarif, Schneider, Laufende …), Tabelle aller Spiele des
Abends, Endabrechnung „wer zahlt wem“. Dazu gehört die Rückzahlung eines stehengebliebenen Potts
(Stock, K3c) zu gleichen Teilen in der Endabrechnung (REGELN.md, Annahme 13).

- **Abhängigkeit:** K7 für den Verlauf.
- **Stand:** umgesetzt (November 2026). Reine, getestete Rechnung im Kern
  (`packages/core/src/settlement.ts`, Tests `core/test/settlement.test.ts`): `breakdownOf`
  (Bestandteile → Faktoren → Betrag), `ledgerOf` (Stand nach jedem Spiel), `settleUp`
  (Pott zurück, möglichst wenige Überweisungen). Oberfläche: Aufschlüsselung im Ergebnis-Dialog
  (auch Ramsch), Knopf „Tabelle“ in der Leiste (Dialog „Der Abend“ mit Tabelle und „Wer zahlt
  wem“), „Verlassen“ zeigt erst die Abrechnung. `TableView.history` reichte aus – keine
  Protokolländerung. E2E in `e2e/abend.spec.ts`. Neue Annahmen 26–27 in `REGELN.md` (bitte
  prüfen); Gestaltung in `DESIGN.md` („Abrechnung und Abend“, Lukas soll noch bestätigen).

### U5 · Installierbar (PWA) und Android

Web-App-Manifest, Icons, Service Worker für Offline-Start. Danach prüfen, ob eine Android-Hülle
(Capacitor oder Tauri) über die PWA hinaus nötig ist.

- **Abnahme:** Lighthouse „installierbar“; App startet ohne Netz bis zum Startbildschirm.

- **Entscheidung 12.11.2026:** Lukas hat die installierbare Web-App getestet (auch offline); sie
  reicht. Keine Android-Hülle.

### U6 · Atmosphäre (gestrichen)

Töne und Sprüche/Emotes am Tisch. Am 12.11.2026 von Lukas gestrichen: Das Spiel soll tonlos und
einfach bleiben.

### U7 · Mehrsprachigkeit (gestrichen)

Sprachdateien für Hochdeutsch, Bairisch, Englisch. Am 12.11.2026 von Lukas gestrichen: Die App
bleibt deutsch.

### U8 · Kleinigkeiten vom Testabend (12.11.2026)

Vier kleine Funde, die zusammen ein Paket ergeben.

- **Bot-Namen:** Die Bots heißen „Saller Wolfe“, „Lengschwendtner Sepp“ und „Ziegler Fritz“
  (bisher `DEFAULT_BOT_NAMES` in `packages/net/src/host.ts`), der vierte (nur für den Fall ohne
  Menschen am Tisch) „Weber Max“. Lange Namen müssen am Platz
  und in der Tabelle sauber kürzen.
- **„Am Zug“ zentrieren:** Die Marke „am Zug“ sitzt beim Spielerplatz nicht mittig unter dem
  Namen bzw. Bild. In allen drei Größen (hochkant, quer, Desktop) prüfen.
- **Spielverlauf auch im Ramsch:** Nach einem Ramsch fehlt „So wurde gespielt“; den Verlauf
  (`GameHistory.tsx`) auch in `RamschResult.tsx` zeigen. Hängt mit U4 zusammen, das dieselben
  Dialoge anfasst; U4 ist inzwischen in main.
- **Regel-Tafel des Gastes läuft über:** In der Lobby ragt beim Gast die rechte Spalte der Tafel
  „Regeln“ (`RulesSummary`, `#lobby-rules`) über den rechten Rand hinaus. Die Werte brechen
  wortweise um, stehen aber außerhalb der Tafel (Bildschirmfoto vom Testabend, Desktop etwa
  1500 px breit). Die Werte müssen innerhalb der Tafel umbrechen. Bei vielen Einstellungen
  (Ramsch mit Unteroptionen, Laufende je Spielart, Hausregeln) bleibt alles lesbar, in allen drei
  Größen.

- **Stand:** umgesetzt (November 2026). Bot-Namen in `packages/net/src/host.ts` (Menschen
  verbrauchen keinen Namen, „Weber Max“ erscheint nur bei vier Bots); Namen am Platz auf zwei
  Zeilen gekürzt. Marke „am Zug“ beim oberen Platz im breiten Tisch jetzt mittig unter dem Namen.
  Ramsch zeigt den Verlauf. Regel-Tafel: Bezeichnung über dem Wert, Werte brechen in der Tafel um.
  Tests: `e2e/kleinigkeiten.spec.ts`; Bilder `docs/bilder/u8-*.png`.
- **Modell:** Sonnet.
- **Abnahme:** Bot-Namen in Lobby, Tisch und Ergebnis; E2E prüft den Verlauf nach einem Ramsch;
  Bildschirmfotos der Marke „am Zug“ und der Regel-Tafel des Gastes (alle Optionen an) in drei
  Größen; ein E2E- oder Layout-Test prüft, dass die Regel-Tafel nicht über ihren Rand ragt.

---

### U9 · Mehrere Kartensets (erledigt)

Der Gastgeber wählt beim Eröffnen bzw. in der Lobby das Kartenbild für alle (Backlog „Mehrere
Kartensets“). Erster weiterer Satz: das Salzburger Bild (Tiroler Wattkarten).

- **Stand:** Grundlage umgesetzt (12.11.2026): `RuleSet.cardSet` (Kern prüft nur die Form der
  Kennung; Protokoll 18, Speicherstand 17), Registry `apps/web/src/ui/cardTheme.tsx` mit Rückfall
  auf bayerisch, `CardThemeContext` am Tisch, Lobby-Auswahl mit Vorschau, Anzeige in der
  Regel-Tafel. Salzburger Satz als eigene Vektorzeichnung (36 Karten samt Weli,
  `apps/web/scripts/karten/salzburger.mjs`). Tests: `packages/core/test/ruleset.test.ts`,
  `packages/net/test/lobby.test.ts`, `apps/web/src/ui/cardTheme.test.ts`, `e2e/kartensets.spec.ts`.
  Bilder: `docs/bilder/kartensets/`.
- **Entscheidung 12.11.2026:** Lukas hat den Salzburger Satz abgenommen; er bleibt vorerst, wie er
  ist (ohne Eckzeichen, bayerischer Rücken). In der Lobby heißt er „Salzburger“.
- **Abnahme:** Wahl reist mit Sicht, Protokoll und Speicherstand und wird vom Host geprüft; ein
  weiterer Satz braucht keinen Eingriff in die Spiellogik; alle Karten liegen vor; `check`,
  `build`, `e2e` sauber.
- **Modell:** Opus.

## B – Bots (`packages/bots`)

### B1 · Bot, der vernünftig spielt (erledigt)

Umgesetzt als `createHeuristicBot` in `packages/bots/src/heuristicBot.ts`; Quote und Regeltreue
in `packages/bots/test/heuristicBot.test.ts`. Bekannte Schwächen: kannte die Tischregeln nicht
(mit B3 behoben), merkt sich nach dem
Wiederherstellen eines Tisches nur die Stiche ab dann, zählt keine Augen mit.

Heuristik-Bot: sagt nach Blattstärke an (Trumpfzahl, Laufende, freie Farben), spielt sinnvoll
(Partner schmieren, Trumpf ziehen als Spieler, Rufsau suchen als Gegner).

- **Abnahme:** Gewinnt über 1000 Spiele (fester Seed-Satz) deutlich gegen `createRandomBot`;
  die Quote steht als Test mit Schwelle im Repo. Entscheidet in unter 50 ms.

### B2 · Spielstärken (erledigt)

Mehrere Stufen wählbar; optional Suchverfahren (Monte-Carlo über mögliche Kartenverteilungen).

- **Stand:** Drei Stufen, in der Lobby für alle Bots wählbar (`RuleSet.botStrength`, Standard
  „Normal“; Protokoll 15, Speicherstand 14): „Anfänger“ (`createBeginnerBot`: zählt nicht mit, 40 %
  Fehlgriffe, überreizt knappe Sauspiele), „Normal“ (`createHeuristicBot` aus B1, unverändert) und
  „Stark“ (`createStrongBot`: Monte-Carlo-Suche über Kartenverteilungen aus der eigenen Sicht,
  Heuristik als Ausspielstrategie, beim Ansagen knapper Blätter ebenfalls simuliert). Feste Budgets
  in simulierten Karten, eine Uhr nur von außen (Web: 200 ms). Gemessen (gepaart, gleiche Karten):
  Stark ≈ +9,5 ct je Spiel gegenüber Normal (1200 Spiele, Standardfehler 1,6), Anfänger ≈ −7,7 ct (4000 Spiele, 0,9). Entscheidungszeit „Stark“ auf dem Entwicklerrechner im Schnitt ≈ 16 ms, höchstens
  ≈ 65 ms. Tests: `packages/bots/test/strength.test.ts`, `strengthBeginner.test.ts`, `strengthLegality.test.ts`; große Läufe mit
  `BOTS_FULL=1`. Offen: Vertretungen spielen in der Tischstärke (auch „Anfänger“); „Stark“ überlässt
  Vorspiel (Hochzeit) und Hausregeln beim Ansagen der Heuristik (seit B3 ansagefähig) und spielt nach dem Neuladen das
  laufende Spiel wie „Normal“ zu Ende.
- **Abnahme:** Stark schlägt Normal, Normal schlägt Anfänger deutlich (Schwellen als Test);
  Regeltreue aller Stufen über viele Spiele; Laufzeit-Test; `check`, `build`, `e2e` sauber.

### B3 · Bots für Sonderspiele und Hausregeln (erledigt)

Der Heuristik-Bot kennt die Tischregeln und die neuen Spielarten: sagt Eisenbahner,
Hawaii-Habicht und (arabische) Hochzeit bei passendem Blatt an, nimmt Hochzeiten sinnvoll an,
spielt Ramsch mit Blick auf Jungfrau und Durchmarsch, sagt Kontra bei starkem Blatt.

- **Modell:** Opus.
- **Abhängigkeit:** die jeweiligen K- und H-Pakete (dort spielt der Bot nur regelgerecht mit).
- **Abnahme:** Je Variante ein Test mit festem Seed-Satz gegen `createRandomBot` mit Schwelle, wie
  in B1; Bot sagt nie eine abgeschaltete Spielart an.
- **Stand:** umgesetzt. Die Tischregeln bekommt jeder Bot bei jedem Zug vom Host
  (`Bot.decide(view, rules?)`, `host.ts` gibt `rules` des laufenden Spiels mit); ohne sie gelten
  die Standardregeln. Der Heuristik-Bot bewertet nur erlaubte Spielarten (`allowedKinds`, Tout nur
  mit `allowTout`) – die Schwäche aus B1 („Ich würde“ für Abgeschaltetes) ist weg. Neu in
  `packages/bots/src`: Bewertung für Eisenbahner (wie Wenz, eigene Schwelle) und Hawaii-Habicht
  (alle zwölf Farbpaare, `rateHawaii`) in `heuristicBot.ts`; Hochzeit und arabische Hochzeit
  ansagen, annehmen, zurückgeben in `hochzeit.ts`; Kontra und Re in `doubling.ts`; Ramsch mit
  Durchmarsch-Versuch und -Abwehr (`ramschCard`); vor dem Hawaii-Wechsel setzt er verfallende
  Trümpfe zuerst ein und hält Karten der zweiten Farbe (`trumpCost`, `finalOrder`). Selbstspiel
  mit allen Optionen (6000 Spiele): Siegquote der Ansager Sauspiel 74 %, Solo 78 %, Eisenbahner
  89 %, arabische Hochzeit 83 %, Hochzeit 82 %, Hawaii-Habicht 65–70 %; Kontra gewinnt 54–64 %.
  Tests: `packages/bots/test/sonderspiele.test.ts` (je Variante fester Seed-Satz gegen
  Zufalls-Bots, mit und ohne die Variante; Entscheidungszeit), `sonderspieleFaelle.test.ts`
  (nie Abgeschaltetes, Einzelfälle), Regeltreue mit allen Optionen in `heuristicBot.test.ts`.
  Lange Läufe: `BOT_LONG=1 npx vitest run packages/bots` (Zahlen mit `BOT_REPORT=1`).
  Annahmen 32, 36, 42 und 70–74. Offen: Bots sagen Kontra/Re nur, wenn sie am Zug sind
  (Annahme 71) – Kontra außer der Reihe bräuchte einen eigenen Weg im Host.

### B4 · Ansage-Tabellen per Simulation

Die Ansage ist der Teil, in dem am meisten Geld steckt. Ob sich ein Spiel mit einem Blatt lohnt,
lässt sich als Erwartungswert in Cent ausrechnen.

- **Umfang:** Ein Skript (`packages/bots/scripts/` o. ä., nicht im Browser) spielt für viele
  Blätter je Spielart sehr viele Verteilungen mit dem starken Bot durch und verdichtet das
  Ergebnis zu einer kompakten Tabelle. Merkmale sind etwa Zahl der Trümpfe, Ober/Unter,
  Laufende, freie Farben, Sauen und Position. Die Tabelle liegt als Datei im Repo (wenige kB)
  und ersetzt bzw. ergänzt die handgesetzten Schwellen in `rateContract`.
- **Nutzen:** Alle Bot-Stufen und Max (`adviseBid`) bekommen dieselbe belegte Grundlage; Max kann
  sagen „mit diesem Blatt bringt ein Wenz im Schnitt etwa +18 Cent“.
- **Modell:** Opus.
- **Abnahme:** Tabelle für alle Spielarten und Besetzungen (lang/4, kurz/4, kurz/3), Erzeugung
  reproduzierbar über Seed und dokumentiert. Bots mit Tabelle schlagen Bots ohne Tabelle im
  gepaarten Vergleich messbar (Schwelle als Test wie in B2). Max nutzt sie bei der Ansage.
  Laufzeit im Browser unverändert.
- **Stand:** umgesetzt (November 2026), auf dem Branch noch nicht in `main`. Erzeugung
  `packages/bots/scripts/ansage-tabellen.ts` (Heuristik an allen Sitzen, 10 000 Blätter je
  Spielart und Besetzung × 64 Verteilungen, Seed 2026, 16 Minuten auf 16 Threads), Tabelle
  `packages/bots/src/ansageTabelle.ts` (logistische Modelle in Wahrscheinlichkeiten, Tarif erst
  beim Abfragen; 26 Zellen: alle Spielarten inklusive Hochzeit, Eisenbahner, Hawaii-Habicht in
  allen drei Besetzungen), Abfrage `ansageWert` in `ansage.ts`. Heuristik, Anfänger und Stark sagen
  danach an (Zweikampf und Tout eingeschlossen), Max bewertet die Ansage damit und nennt den Wert
  (`Advice.ansage`). Gepaart: Normal +4,9 ct je Spiel (lang/4), +11 bis +15 ct (Hausregeln, kurz/4,
  kurz/3), Stark +2,9 ct. Verfahren, Zahlen und Grenzen: `docs/STRATEGIEN.md`, „Ansage-Tabellen“;
  neue Bot-Annahme 75 in `docs/REGELN.md` (noch nicht bestätigt). **Korrektur nach der Abnahme:**
  Der Bettel war stark überschätzt (blanker Schellen-Ober und -Zehner: +9 bis +19 Cent, gemessen
  −66 bis −28). Jetzt verteidigen beim Bettel „Stark“-Gegenspieler in den Probespielen (4000 Blätter
  × 32 Verteilungen je Besetzung), die Heuristik verteidigt den Bettel besser, und der Bettel hat
  eigene Merkmale je Farbe; Fall-Tests in `packages/bots/test/ansage.test.ts`. Bekannte Abweichung:
  Bettel-Blätter der Verteilung 2-2-2-2 ohne freie Farbe (siehe STRATEGIEN, „Grenzen“). Offen: die
  Faustregel-Werte aus T4 mit den neuen Bots nachmessen.

### B5 · „Stark“ mit gewichteten Verteilungen (erledigt)

Heute verteilt „Stark“ die unbekannten Karten gleich wahrscheinlich (Perfect Information Monte
Carlo). Besser: Verteilungen danach gewichten, wie gut sie zu dem passen, was die anderen bisher
gespielt und angesagt haben („policy-based inference“, beim Skat ein großer Sprung).

- **Umfang:** Ein Modell schätzt, wie wahrscheinlich ein beobachteter Zug bei einer bestimmten
  Hand ist. Zuerst die Heuristik selbst als Modell, später ggf. gelernt. Die Stichprobe wird
  danach gewichtet bzw. ausgewählt. Dazu gehören: Ansage (wer „weiter“ sagt, hat kein starkes
  Blatt), Schmieren, Abwerfen, Davonlaufen. Erwünschter Nebeneffekt: Verstecken und Signalisieren
  werden sichtbar wertvoller.
- **Modell:** Opus.
- **Abhängigkeit:** sinnvoll nach B4 (gemeinsame Messung), aber nicht zwingend.
- **Abnahme:** Gepaarter Vergleich gegen das heutige „Stark“ mit fester Schwelle; Regeltreue;
  Entscheidungszeit im Browser weiter unter 300 ms (Budget anpassen); Max nutzt die neue Suche
  automatisch, seine Tests bleiben grün.
- **Stand:** umgesetzt (November 2026), auf dem Branch noch nicht in `main`. Gewichtung in
  `packages/bots/src/inference.ts`: Ansage aller anderen (Ansage-Tabelle), Kontra/Re und jede
  gespielte Karte (Heuristik nachgespielt) als weiche Wahrscheinlichkeit; je Verteilung sechs
  Kandidaten, gezogen nach Gewicht. Ersetzt `respectBids` im Tutor. Kern und Ansage-Merkmale
  merken sich Kartenordnung bzw. Spielgeometrie (gleiche Ergebnisse, Heuristik und Suche etwa
  2,5-mal schneller); damit bekommt „Stark“ das Budget von Max (5000). Gepaart gegen „Stark“ vor
  B5 (16 000 Spiele): **+2,03 ± 0,35 ct je Spiel**; davon das Budget allein +1,57 ± 0,33, die
  Gewichtung allein +0,46 ± 0,34 (nicht sicher von null verschieden). Bei Max' Budget senkt die
  Gewichtung den Entscheidungsverlust gegen die wahre Verteilung um 0,47 ± 0,18 ct je Kartenwahl
  (gut 8 %). Laufzeit: Stark im Schnitt 94 ms, höchstens 158 ms je Kartenwahl; Max im Schnitt
  45 ms, höchstens 119 ms. Faustregeln neu gemessen (23 von der Suche abhängige Regeln): keine
  verschiebt sich um mehr als zwei Standardfehler, `werte.ts` unverändert. Einzelheiten:
  `docs/STRATEGIEN.md`, „Gewichtete Verteilungen (B5)“.

### B6 · Neuronales Netz aus Spielen gegen sich selbst (Forschung)

Ein Netz lernt Ansage und Kartenspiel aus Millionen Spielen gegen sich selbst (Ansätze wie
ReBeL oder „Student of Games“, bei Bridge 2022 auf Weltklasseniveau). Der reine, über Seeds
reproduzierbare Kern liefert die Trainingsdaten.

- **Erst ein Entwurf:** Er klärt das Verfahren (Destillation aus „Stark“, dann Selbstspiel; Netz
  für Politik und Wert über die eigene Sicht), den Trainingsaufwand (lokal oder in der Cloud,
  Kosten), die Größe des Netzes und die Ausführung im Browser. Dafür wäre eine neue Abhängigkeit
  nötig, etwa ONNX Runtime Web oder eine eigene kleine Inferenz. Danach entscheidet Lukas.
- **Modell:** Fable für den Entwurf (prägt Architektur und Abhängigkeiten), Opus für die
  Umsetzung.
- **Abhängigkeit:** B5 als Messlatte; Lukas' Entscheidung nach dem Entwurf.
- **Abnahme (Entwurf):** Dokument mit Verfahren, Aufwand, Risiken und einem kleinen Machbarkeits-
  versuch (z. B. Netz, das „Stark“ beim Zugeben nachahmt, mit Trefferquote).

### B7 · Bot-Stufe „KI“ aus dem gelernten Netz

Eine vierte Stufe neben Anfänger, Normal und Stark: Im Kartenspiel entscheidet das Netz, das das
Forschungsprojekt (`Schafkopf_ML`, P10) per Selbstspiel gelernt hat. Grundlage:
`Schafkopf_Paper/notizen/p13-app-paket.md` (Vorschlag), `p13-rueckfuehrung.md` (Messwerte,
Format). Erwartet laut P11: ≈ +0,33 SP je Spiel gegen „Normal“, ≈ +0,19 gegen „Stark“ (Regelumfang
Stufe 1, gegen Bots).

- **Umfang:** Kodierung der Sicht in TypeScript (`packages/bots/src/netz/encode.ts`, nachgebaut
  aus `crates/skcore/src/encode.rs`, Version 1), Inferenz in reinem TS (`netz/sknn.ts`, Format
  `sknn/1`, keine Abhängigkeit), Bot `createNetBot`. Das Netz spielt Karten und entscheidet Kontra
  (Spritze, nur mit Trumpf) in Sauspiel, Solo, Wenz, Farbwenz und Tout mit langem Blatt zu viert.
  Ansage, Re, Vorspiel und alle übrigen Spiele (Ramsch, Bettel, Geier, Hochzeit, Hausregeln, kurzes
  Blatt) übernimmt „Stark“; ebenso, solange die Gewichte laden oder das Laden fehlschlägt.
  Gewichte int8 als statische Datei `apps/web/public/netz/seed1-ende.int8.sknn` (2,96 MB, gzip
  2,48 MB), erst geladen, wenn die Stufe gewählt ist, Prüfsumme und `encoding_version` geprüft;
  gerechnet im Web Worker.
- **Modell:** Opus.
- **Abnahme:**
  1. Kodierung TS ↔ Rust bitgenau auf ≥ 10⁵ Partien (Erweiterung des Differentialtests aus
     `Schafkopf_ML/difftest`, liegt in `packages/bots/scripts/netz/`), dazu gleiche Aktion.
  2. `sknn.ts` gegen PyTorch: Prüfzustände aus `p13_export.py zustaende` als Fixture, Logits
     ±10⁻⁴.
  3. Spielstärke in der App (gepaart, gleiche Karten): KI gegen 3× Normal ≈ +0,3 SP, gegen
     3× Stark ≈ +0,2 SP je Spiel; deutliche Abweichung heißt Fehler suchen.
  4. Laufzeit je Zug im Browser gemessen; Regeltreue über viele Spiele; `check`, `build` sauber.
- **Offen für Lukas:** Gewichte im öffentlichen Repo veröffentlichen (MIT)? Bis dahin nur auf dem
  Branch.
- **Stand:** umgesetzt (Dezember 2026), in `main` seit 06.12.2026. Abnahme 1:
  10⁵ Partien, 3,2 Mio. Karten- und 60 743 Spritzen-Vektoren bitgleich, Masken gleich. Abnahme 2:
  Logits und Hilfskopf < 10⁻⁴. Abnahme 3 (gepaart, SP nach TO25): gegen 3× Normal
  **+0,292 ± 0,014 SP** (+5,8 ct, 20 000 Spiele), gegen 3× Stark **+0,046 ± 0,034 SP** (+0,4 ct,
  4 000 Spiele). Bezug P11 mit derselben Aufteilung (Ansage nach B4, Karten und Spritze vom Netz):
  +0,320 bzw. +0,149 – dort aber gegen einen Rust-Nachbau von „Stark“. Das App-„Stark“ ist stärker:
  Normal gegen 3× Stark in der App −0,406 ± 0,039 SP, in P11 −0,327. Gemessen am jeweiligen
  „Stark“ liegt die KI in App und P11 gleich weit über der Summe der Einzelabstände (+0,157 bzw.
  +0,149); der Abstand zu P11 kommt also vom stärkeren Gegner, nicht von der KI. Gegen Normal
  bleiben ≈ 0,03 SP unter P11, plausibel durch die andere Versteigerung der App (Ansage-Merkmale
  angenähert) und Kontra nur durch den Ausspieler. Abnahme 4: Kartenzug in Node ≈ 2 ms inklusive
  Kodierung; im Browser (Web Worker, Desktop) Laden mit Prüfsumme 33 ms vom lokalen Server, erster
  Aufruf 5,5 ms, danach Median 1,7 ms, p95 1,9 ms je Rechnung samt Nachrichtenweg; Handy nicht
  gemessen. Einzelheiten: `docs/ARCHITEKTUR.md`, „KI im Einzelnen“.

## T – Trainer (`packages/tutor`, `apps/web`)

Ein Tutor, der Leute, die Schafkopf schon können, zu besseren Spielern macht. Er sitzt als Figur
mit Sprechblase am Tisch und zeigt, was sinnvoll wäre und warum. Lukas' Vorgaben vom 12.11.2026:

- **Nur beim Spiel allein gegen Bots.** Am Tisch mit Freunden gibt es ihn nicht.
- **Vorher und hinterher:** Man kann ihn vor einem Zug fragen und bekommt danach eine kurze
  Bewertung. Dazu gibt es Auswahlfragen, etwa „Soll ich mit diesen Karten spielen?“, „Ein anderer
  spielt schon – lohnt sich jetzt ein Wenz?“ oder „Welche Karte ist sinnvoll und welche Strategie
  steckt dahinter?“.
- **Automatikmodus wie ein Lehrer:** Von selbst meldet er sich nur in wichtigen Momenten, und dann
  lieber mit einer Frage als mit der Lösung: „Dein Vordermann hält den Stich. Was wäre hier
  sinnvoll?“ Erst wer will, bekommt die Antwort mit Begründung. Wie genau, entscheidet die
  Umsetzung nach dem, was pädagogisch am meisten bringt.
- **Umfang:** Ansage, Kartenspiel, Kontra und Re sowie ein Rückblick nach dem Spiel. Im Rückblick
  zeigt „So wurde gespielt“, wo man anders hätte spielen sollen.

### T1 · Strategien sammeln und Tutor-Kern

Erst die Strategien, dann die Rechnung, noch ohne Oberfläche.

- **Strategie-Katalog:** neues Dokument `docs/STRATEGIEN.md`. Darin steht, was die Bots schon
  können (Heuristik aus B1/B3, Monte-Carlo-Suche „Stark“ aus B2), dazu eine Recherche im Netz zu
  gängigen Strategien und Faustregeln. Themen: Ansage nach Blattstärke, Zweikampf, Tout, Trumpf
  ziehen, Schmieren, Rufsau suchen und davonlaufen, Abwerfen und Farben freispielen, Stich halten
  oder übernehmen, Spatzen, Bettel, Wenz und Geier, Hochzeit, Ramsch, Kontra und Re. Jede
  Faustregel bekommt eine Kennung, eine Bedingung, eine kurze Begründung für Spieler und die
  Quelle. Fremde Texte werden nicht abgeschrieben, nur eigene Zusammenfassungen mit Quellenangabe.
- **Tutor-Kern** als neues Paket `packages/tutor` (hängt nur von `core` und `bots` ab), rein und
  über einen Seed bestimmt:
  - Er bewertet Ansage, Karten und Kontra aus der eigenen Sicht (`HandView` plus Tischregeln) mit
    der Suche des starken Bots.
  - Er erkennt, welche Faustregeln in der Lage greifen, und begründet damit.
  - Er stuft ein, wie wichtig der Moment ist (für den Automatikmodus).
  - Er bewertet einen gemachten Zug hinterher und sagt, wie viel er gekostet hat.
  - Er hat nie mehr Wissen als die eigene Sicht.
- **Modell:** Opus (Recherche, Urteilsvermögen, Schnittstelle).
- **Abnahme:** `docs/STRATEGIEN.md` mit mindestens 25 Faustregeln. Tests mit festen Lagen je
  Faustregel (Lage → Empfehlung und Kennung der Regel). Test, dass der Tutor nichts Verdecktes
  nutzt. Entscheidungszeit unter 300 ms. `npm run check` sauber.
- **Stand:** umgesetzt (November 2026), auf dem Branch noch nicht in `main`. `docs/STRATEGIEN.md`
  mit 31 Faustregeln (Bot-Wissen, Recherche, acht entschiedene Widersprüche, Didaktik,
  Textvorschläge für T2). Paket `packages/tutor`: `advise` (Werte aller Möglichkeiten, Empfehlung,
  höchstens zwei Faustregeln, Ausnahmen, Denkanstoß), `importance` (Automatikmodus ab „hoch“ =
  ein Tarif Einsatz), `review` (gut/vertretbar/Fehler, Verlust, Faustregel), `questionsFor`
  (Auswahlfragen als Kennungen). Rechnung über neue Bot-Funktionen `evaluateCards`,
  `evaluateContracts`, `evaluateDouble`; dazu `respectBids` (Ansager mit plausiblem Blatt) und ein
  Signifikanztest gegen das Rauschen der Stichprobe. Tests in `packages/tutor/test`: je
  Faustregel eine Lage, verdeckte Karten vertauscht → gleiche Antwort, Laufzeit unter 300 ms
  (gemessen 20–150 ms). Offen für T2: Hochzeit annehmen/zurückgeben berät der Tutor noch nicht (→ T3).

### T2 · Tutor am Tisch

- **Figur:** am Tisch mit Sprechblase, ruhig, ohne Ton und ohne springende Flächen. Ein- und
  ausschaltbar beim Start „Allein gegen Bots“.
- **Fragen auf Knopfdruck:** Auswahlfragen passend zur Lage (Ansage, Zweikampf, Kartenwahl,
  Kontra). Die Antwort kommt in Stufen: erst ein Denkanstoß, dann die Empfehlung, dann die
  Begründung mit Faustregel.
- **Automatikmodus:** nur in wichtigen Momenten (Schwelle aus T1), zuerst als Frage.
- **Hinterher:** eine kurze Bewertung, wenn ein anderer Zug klar besser gewesen wäre. Nach dem
  Spiel markiert der Rückblick in „So wurde gespielt“ diese Stellen, mit kurzer Erklärung.
- Gestaltung nach DESIGN.md, Texte in `de.ts`. Die Rechnung läuft im eigenen Browser, in einem
  Web Worker, wenn es nötig ist.
- **Modell:** Opus (Gestaltung und Didaktik).
- **Abhängigkeit:** T1.
- **Abnahme:** E2E: Allein gegen Bots mit Trainer, eine Frage stellen, Antwort in drei Stufen,
  Rückblick nach dem Spiel. Am Tisch mit Freunden gibt es keinen Trainer (Test). Bildschirmfotos
  in drei Größen für Lukas.
- **Stand:** umgesetzt (November 2026), auf dem Branch noch nicht in `main`. Der Trainer heißt
  **Max Weber** (in der Blase „Max Weber“, an der Figur „MW“ und „Max“). Nur allein gegen Bots
  (eigener Tisch ohne Link, man sitzt selbst); in der Lobby Tafel „Trainer“, Standard an, mit
  Automatik (Begründung in DESIGN.md). Rechnung im Web Worker (`apps/web/src/tutor/`), nichts
  geht über das Netz. Figur an fester Stelle, Sprechblase liegt über dem Tisch (springt nicht,
  Layout-Test mit auf- und zugehender Blase). Auswahlfragen aus `questionsFor` plus „War mein
  letzter Zug gut?“; Antwort in drei Stufen, ab Stufe 2 die Empfehlung am Tisch hervorgehoben
  (Karte, Ansage-Knopf, Kontra/Re). Automatik: nur bei `importance.auto`, höchstens einmal je
  Stich, nie zweimal hintereinander mit derselben Faustregel, zuerst der Denkanstoß; abschaltbar
  in der Blase und in der Lobby. Hinterher: jeder eigene Zug wird bewertet; echte Fehler spricht
  Max im Automatikmodus an, im Rückblick „So wurde gespielt“ markiert er die teuersten drei mit
  Satz und Faustregel. Texte in `de.ts` (`TUTOR_TEXT`). Tests: `apps/web/src/tutor/*.test.ts`,
  `e2e/trainer.spec.ts`, `e2e/layout.spec.ts`; Bilder `docs/bilder/tutor/`.
  - **Hochzeit:** Annehmen und Zurückgeben berät Max nicht – das bräuchte im Kern eine Bewertung
    des Vorspiels (Probespiele mit getauschter Karte). Im Vorspiel sagt er das ehrlich. Folgepunkt
    (erledigt in T3).
  - **Bot „Weber Max“:** Der vierte Bot heißt weiter so; er sitzt nur an einem Tisch ganz ohne
    Menschen, der Trainer nur mit einem Menschen am Tisch. Beide kommen nie zusammen vor (Test).
  - **Folgepunkt Tutor-Kern:** `karte.abspatzen` wählt bei lauter Trümpfen den schwächsten
    Trumpf (z. B. die Herz-Sau statt des Schellen-Obers); der Begründungstext („keine Trümpfe und
    keine Sauen“) passt dann nicht. Regel oder Text in T1 nachschärfen (erledigt in T3).

### T3 · Max nachschärfen

Folgepunkte aus T2. Die Sprechblase hochkant bleibt, wie sie ist (Lukas, 12.11.2026).

- **Hochzeit beraten:** Annehmen bzw. ablehnen und welche Karte(n) zurück. Probespiele mit
  getauschter Karte über die Suche des starken Bots, Faustregel dazu im Katalog.
- **`karte.abspatzen`:** Mit lauter Trümpfen wählt die Regel den schwächsten Trumpf, der
  Begründungstext („keine Trümpfe und keine Sauen“) passt dann nicht. Regel und Text trennen.
- **Modell:** Sonnet.
- **Abnahme:** Fall-Tests für Hochzeit annehmen/ablehnen/zurückgeben und für Abspatzen mit
  lauter Trümpfen; E2E Hochzeit mit Max; `check`, `build`, `e2e` sauber.
- **Stand:** umgesetzt (November 2026), auf dem Branch noch nicht in `main`.
  - **Hochzeit:** Neue Frage `prelude` (`AskKind`) mit Möglichkeiten `{ type: 'prelude', move }`
    (annehmen, ablehnen, `give` mit den Karten). Rechnung über die neuen Bot-Funktionen
    `evaluateWeddingOffer` (annehmen: Probespiele mit geschenkten Trümpfen und der Rückgabe des
    Heuristik-Bots; ablehnen = 0) und `evaluateWeddingGive` (höchstens sechs Rückgaben, gleiche
    Verteilungen). Der Hochzeiter ist eine Stichprobe: genau `n` Trümpfe, dazu Farbkarten, die zu
    seiner Ansage passen; wer vor einem abgelehnt hat, hätte nicht angenommen. Nur die eigene Sicht
    (Test „nichts Verdecktes“ auch für das Vorspiel). Vier neue Faustregeln
    (`hochzeit.annehmen.trumpf`, `hochzeit.ablehnen.schwach`, `hochzeit.zurueckgeben.farbe.frei`,
    `hochzeit.zurueckgeben.klein`), zwei neue Auswahlfragen (`frage.hochzeit.annehmen`,
    `frage.hochzeit.zurueck`). Am Tisch: Max antwortet im Vorspiel wie sonst in drei Stufen; ab
    Stufe 2 bekommt „Ich nehme an“ bzw. „Nein“ den gestrichelten Rahmen, bei der Rückgabe die
    empfohlene Karte. Im Automatikmodus meldet er sich im Vorspiel nicht (Ablehnen ist selten ein
    teurer Fehlgriff); den Zug im Vorspiel bewertet er auch nicht hinterher (kein Rückblick-Eintrag).
    Die Antwort „Bei der Hochzeit kann ich dir noch nicht helfen“ entfällt.
  - **Abspatzen:** `karte.abspatzen` gilt nur noch mit einer Farbkarte (Spatz). Neu
    `karte.abspatzen.trumpf` für lauter Trümpfe: der Trumpf mit den wenigsten Augen, dann der
    schwächste (nicht die Herz-Sau). Eigener Text für Titel, Begründung, Denkanstoß.
  - Tests: `packages/tutor/test/hochzeit.test.ts` (annehmen, ablehnen, zurückgeben, einfach und
    arabisch, nichts Verdecktes), je Faustregel ein Fall in `faelle.ts` (jetzt 36), `e2e/hochzeit-max.spec.ts`
    (Allein gegen Bots, Seed 39, Bot bietet die Hochzeit an). Laufzeit je Frage unter 300 ms
    (gemessen 20–150 ms; unter hoher Last des Rechners mehr).
  - Die Sprechblase hochkant ist unverändert.

### T4 · Faustregeln nachmessen

Jede der 31 Faustregeln aus `docs/STRATEGIEN.md` bekommt einen gemessenen Wert: Wie viel Cent
bringt es im Schnitt, sie zu befolgen?

- **Umfang:** Gepaarter Vergleich wie in B2. Dieselben Verteilungen spielt einmal ein Bot, der
  die Regel befolgt, und einmal einer, der in genau diesen Lagen die nächstbeste andere Karte
  nimmt. Ergebnis je Regel: Wert in Cent mit Standardfehler und wie oft die Lage vorkommt. Das
  Messen läuft als Skript hinter einer Umgebungsvariable, nicht in CI.
- **Nutzen:** `STRATEGIEN.md` sortiert die Regeln nach Wert. Max nennt die wichtigen öfter und
  begründet mit belegten Zahlen; Regeln ohne messbaren Nutzen fliegen raus oder werden
  umformuliert.
- **Modell:** Sonnet.
- **Abnahme:** Tabelle in `STRATEGIEN.md` mit Wert, Fehler und Häufigkeit je Regel; Messung
  reproduzierbar (Seed, Befehl dokumentiert); Max gewichtet nach Wert (Test).
- **Stand:** erledigt (November 2026), in `main`. Messskript
  `packages/tutor/scripts/messen.ts` (läuft als Test hinter `TUTOR_MESSEN=1`, nicht in CI),
  Ergebnisse in `packages/tutor/messungen/`, Werte für Max in `packages/tutor/src/werte.ts`.
  Tabelle und Verfahren in `STRATEGIEN.md`, „Messung der Faustregeln“. 34 von 34 Regeln gemessen (neu gemessen nach T3 und nach B4, am 13.11.2026);
  `re.mit.reserve` und `ramsch.durchmarsch.verhindern` zu selten. Max ordnet greifende Regeln nach
  Wert und nennt ihn, wenn er sicher über null liegt. Nach B4 schaden `ansage.ruffarbe.kurz` (−13,6 ct),
  `ansage.tout.nur.sicher`, `ansage.bettel.nur.sicher` (Widerspruch zur Ansage-Tabelle, ungeklärt) und
  `karte.hinten.billig.stechen`; weitere Kandidaten stehen in der Einordnung.

### T5 · Schädliche Faustregeln überarbeiten

Die Neumessung nach B4 (T4, Stand 13.11.2026) zeigt Regeln, die im Schnitt Geld kosten. Max bringt
sie trotzdem noch als Lehrstoff. Sie sollen umformuliert, an die Ansage-Tabelle angeglichen oder
gestrichen werden.

- **Umfang:**
  - `ansage.bettel.nur.sicher` (−9,5 ± 1,7 ct, vorher +7,2) und `ansage.tout.nur.sicher`
    (−13,6 ± 3,7 ct): Die Regeln widersprechen der Ansage-Tabelle aus B4. Klären, wer recht hat
    (Tabelle mit Simulation durch „Stark“ ist die belegte Grundlage). Regel so umformulieren, dass
    sie zur Tabelle passt, oder streichen und Max bei Bettel/Tout auf die Tabelle verweisen lassen.
  - `ansage.ruffarbe.kurz` (−13,6 ± 2,0 ct): Vorliebe für die Sau zur eigenen Zehn streichen, nur
    „kurze Ruffarbe“ behalten; neu messen.
  - `karte.hinten.billig.stechen` (−6,4 ± 1,6 ct): Lage enger fassen (wann lohnt billiges Stechen
    hinten wirklich?) oder streichen.
  - `hochzeit.annehmen.trumpf` (−1,7 ± 0,7 ct) und `ansage.zu.schwach` (kein Nutzen mehr): prüfen,
    ob die Bedingung zur neuen Ansage passt; umformulieren oder streichen.
  - Nach jeder Änderung die betroffenen Regeln mit dem T4-Skript (`TUTOR_MESSEN=1`) neu messen.
- **Grenzen:** Ansage-Tabellen und Bots bleiben unverändert; geändert werden nur die Regeln in
  `packages/tutor` und ihre Texte. Gestrichene Regeln aus `STRATEGIEN.md` mit Begründung entfernen,
  nicht stillschweigend.
- **Modell:** Sonnet.
- **Abnahme:** Keine Regel im Katalog misst sicher negativ (Wert + 2 Fehler ≥ 0) oder sie ist mit
  Begründung gestrichen. Max widerspricht bei der Ansage nie der Tabelle (Test mit den
  Bettel-/Tout-Grenzfällen). Tabelle und Einordnung in `STRATEGIEN.md` und `werte.ts` aktuell.
- **Stand:** erledigt (14.11.2026). Bettel (+25,3 ± 2,1 ct) und Tout (+56,4 ± 4,3) folgen der
  Ansage-Tabelle (Test `packages/tutor/test/ansageTabelle.test.ts`); `karte.hinten.billig.stechen`
  ab 14 Augen (−0,5 ± 1,3), `ansage.zu.schwach` an die Tabelle angeglichen (−0,3 ± 0,3);
  `ansage.ruffarbe.kurz` und `hochzeit.annehmen.trumpf` mit Begründung gestrichen (34 Regeln).
  Nebenbei: Der Generator `scripts/werte.ts` schrieb `src/werte.ts` seit T4 nie (die Ersetzung
  traf `{}` nicht); behoben, `werte.ts` enthält jetzt die Messwerte, Max nennt und ordnet nach
  ihnen.

### T6 · Faustregeln aus dem Netz (P14) in Max und „Normal“

Das Forschungsprojekt hat im Paket P14 aus den Abweichungen eines selbst trainierten Netzes von der
Heuristik acht Faustregeln abgeleitet und im Rust-Nachbau der Heuristik gemessen (zusammen
+0,106 SP je Sitz und Partie). Quelle: `Schafkopf_Paper/notizen/faustregeln-aus-netz.md`.

- **Umfang:** Die acht Regeln K1v–K5v, K7v–K9v im Stil von `STRATEGIEN.md` in die bestehenden
  Gruppen einreihen (Quelle NETZ), in Max erkennen und begründen, im Bot „Normal“ als Abwandlung
  der Heuristik spielen. Prüfen, ob „Stark“ (Probespiele mit „Normal“) mitprofitiert.
- **Messung:** In der App nachmessen wie P14/T4 (gepaarter Vergleich gegen das alte „Normal“,
  20 000 Spiele, höchstens 1500 Lagen je Regel). Übernommen wird nur, was mehr als zwei
  Standardfehler über null liegt; der Rest wird begründet verworfen. Gesamteffekt neues gegen altes
  „Normal“; danach alle Max-Regeln neu messen (T4), weil sich die Heuristik ändert.
- **Grenzen:** Ansage-Tabellen bleiben, wie sie sind. Nur Sauspiel, Solo, Wenz und Farbwenz (dort
  hat P14 gemessen); in Geier, Eisenbahner, Hawaii und den Hochzeiten spielt „Normal“ wie bisher.
- **Modell:** Opus.
- **Abnahme:** Tabelle mit P14- und App-Wert je Regel und Urteil in `STRATEGIEN.md`; Gesamteffekt
  gemessen; je übernommener Regel eine feste Lage für Max (`faelle.ts`) und Bot-Tests; Texte in
  `de.ts`; Faustregel-PDF neu gebaut; `check` sauber.
- **Stand:** umgesetzt (06.12.2026), in `main` seit 06.12.2026.
  - **Übernommen (7):** `spieler.einzel.verlierer.abwerfen` (+47,0 ± 4,1 ct je Lage),
    `spieler.letzter.trumpf.einzeln` (+31,1 ± 3,3), `spieler.einzel.klein.ohne.hohe` (+27,6 ± 3,1),
    `kontra.einzel.vier.truempfe` (+24,3 ± 3,2; zu selten für 20 000 Spiele, gemessen in 200 000),
    `gegner.einzel.vorschmieren.leer` (+4,5 ± 1,5), `spieler.ruf.verlierer.abwerfen` (+4,1 ± 0,6),
    `gegner.hoechsten.trumpf.halten` (+1,0 ± 0,4).
  - **Verworfen (1):** `karte.partner.absichern.ohne.top` (+1,7 ± 0,9 ct, 1,9 SE; bei 100 000
    Spielen +1,3 ± 0,35 – zu klein für die Schwelle).
  - **Gesamteffekt:** neues „Normal“ gegen altes +1,90 ± 0,04 ct je Sitz und Spiel (100 000 Spiele,
    jeder Sitz; mit Kontra +1,91 ± 0,04).
  - **Stark:** profitiert nicht messbar (mit gegen ohne Netzregeln −0,3 ± 0,7 ct je Spiel, 3200 Spiele).
  - **Max:** sieben neue Regeln mit festen Lagen und Texten; alle 41 Regeln neu gemessen (T4), neue
    Regeln in der Max-Fassung 3,4–34,4 ct, `gegner.hoechsten.trumpf.halten` ohne messbaren Nutzen,
    `kontra.einzel.vier.truempfe` zu selten. Faustregel-PDF liest die Werte jetzt aus den Messdateien.
  - Code: `packages/bots/src/netzregeln.ts` (Erkennung für Bot und Tutor), Option
    `netzregeln: false` an `createHeuristicBot`/`createStrongBot` für das alte Verhalten (nur
    Messungen); Messung `packages/bots/scripts/netzregeln-messen.ts` hinter `NETZ_MESSEN`.
    Ergebnisse in `packages/bots/messungen/p14/`, Tabelle in `STRATEGIEN.md`, „Faustregeln aus dem
    Netz“.

---

### T7 · Max: Kartenverortung aus dem Netz

Der Hilfskopf des Netzes aus B7 schätzt je ungesehener Karte, wer sie hat (links, gegenüber,
rechts); laut P11 in den Stichen 1–3 beim Rufsau-Besitzer zu 74 % richtig (Kartenlogik allein
55 %) und kalibriert. Max zeigt das an, etwa „Die Rufsau hat mit 80 % dein linker Nachbar“.
Optional eine „zweite Meinung“: wie oft das Netz jede erlaubte Karte spielen würde.

- **Modell:** Opus.
- **Abhängigkeit:** B7 (Kodierung, Gewichte, Worker).
- **Abnahme:** Verortung aus derselben Kodierung wie B7 (Test gegen die Prüfzustände des
  Hilfskopfs); Texte in `de.ts`; nur, wo das Netz das Spiel kennt; Max bleibt ohne Gewichte
  benutzbar.
- **Stand:** umgesetzt (Dezember 2026, in `main` seit 06.12.2026). Frage „Wer hat welche Karten noch?“:
  Rufsau, die zwei höchsten offenen Trümpfe, Trümpfe je Mitspieler, auf Wunsch alle Karten als
  Tabelle; zweite Meinung in der Begründung der Kartenfrage. Rufsau-Besitzer in Stich 1–3: 70 %
  mit KI-Bots, 65 % mit Normal-Bots (P11: 74 % mit dem Agenten als Besitzer). Einzelheiten:
  `docs/STRATEGIEN.md`, „Kartenverortung aus dem Netz (T7)“.

## I – Infrastruktur

### I1 · Veröffentlichung (erledigt)

GitHub Pages einschalten (Settings → Pages → Source: GitHub Actions), ersten Deploy prüfen,
Adresse ins README. Versionen der Actions im Workflow auf den aktuellen Stand heben.

- **Stand:** Pages läuft unter https://dorfbub.github.io/schafkopf/ und steht im README. Actions
  auf den aktuellen Hauptversionen (checkout 7, setup-node 7, upload-pages-artifact 5,
  upload-artifact 7, deploy-pages 5). Der Lauf mit den neuen Versionen wird erst nach dem Push
  geprüft.

### I2 · Ende-zu-Ende-Tests

Playwright: ein Tisch mit zwei Browser-Kontexten, ein ganzes Spiel. Für CI einen Transport ohne
öffentliche Relays verwenden (z. B. `BroadcastChannel`-Transport als weitere Implementierung von
`HostTransport`/`ClientTransport`).

### I3 · Lizenz (erledigt)

Lizenz für das Repo festlegen (Entscheidung von Lukas) und `LICENSE` ergänzen.

- **Stand:** Am 12.11.2026 entschieden: MIT für Code und selbst gezeichnete Karten. Andere sollen
  forken und selbst betreiben dürfen, auch mit Werbung. `LICENSE`, `"license"` in allen
  `package.json`, README und `apps/web/src/assets/LIZENZEN.md` angepasst. Fremde Bilder (etwa
  Salzburger Karten von Wikimedia Commons) behalten ihre eigene Lizenz.
