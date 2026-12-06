"""Baut faustregeln.html für das PDF der Faustregeln.

Texte von Hand (Kurzfassung von docs/STRATEGIEN.md), Werte aus der T4-Messung
(packages/tutor/messungen/<regel>.json), damit sie nach einer neuen Messung nicht abgeschrieben
werden müssen.

Aufruf: npm run faustregeln:pdf
"""
import html, json, pathlib
D = pathlib.Path(__file__).parent
ROOT = D.parent.parent
MESSUNGEN = ROOT / "packages/tutor/messungen"

def messung(rid):
    """(Wert, Fehler, Urteil) aus der Messung; Urteil: n=nützlich, k=kein messbarer Nutzen, s=zu selten."""
    m = json.loads((MESSUNGEN / f"{rid}.json").read_text())
    if m["zuSelten"] or m["cents"] is None: return (None, None, "s")
    v, e = m["cents"], m["fehler"]
    return (v, e, "n" if v > 2 * e else "k")

# (Titel, Wann, Was/Warum, Kennung); „aus dem Netz“ = Faustregel aus P14 (Quelle NETZ)
G = [
 ("Ansage", "Hier steckt das meiste Geld: Die Ansage-Regeln bringen 17 bis 65 Cent je Fall.", [
  ("Wenz nur mit Untern und Farben", "Wenz erlaubt.", "Drei Unter oder zwei mit dem Eichel-Unter, dazu mindestens zwei Sauen. Die Stiche kommen aus den Farben: Zwei Unter mit zwei Sauen, aber kurzen Farben kosten im Schnitt Geld.", "ansage.wenz.unter.und.farben"),
  ("Tout nur, wo es mehr bringt", "Ein sehr starkes Spiel, Tout erlaubt.", "Das Spiel ansagen, das am meisten bringt – mit oder ohne Tout. Ein einziger abgegebener Stich verliert beim Tout alles; sieben Trümpfe mit drei Obern sind als Tout ein Verlust, ohne Tout ein gutes Solo.", "ansage.tout.nur.sicher"),
  ("Solo braucht Trumpflänge", "Ein Farbsolo ist denkbar.", "Sechs Trümpfe mit zwei Obern oder sieben Trümpfe. Fünf Trümpfe mit zwei Obern und zwei Sauen bringen aber genauso viel – die Regel ist eher vorsichtig.", "ansage.solo.trumpflaenge"),
  ("Sauspiel mit Grundblatt", "Sauspiel erlaubt.", "Fünf Trümpfe mit einem der drei höchsten Ober und eine freie Farbe oder Sau; oder vier Trümpfe mit zwei Obern, freier Farbe und Sau; oder sechs Trümpfe mit zwei freien Farben oder einer Sau. Merksatz: zwei Farben im Griff. Selbst ein gutes Sauspiel bringt nur rund 10 Cent.", "ansage.sauspiel.grundblatt"),
  ("Bettel nur, wenn er sich lohnt", "Bettel erlaubt.", "Von unten gedeckt ist ein Bettel sehr gut. Eine einzelne hohe Karte geht, wenn man sie früh abwerfen kann; mehrere oder ein blanker König bzw. eine blanke Sau nicht.", "ansage.bettel.nur.sicher"),
  ("Im Zweikampf nur mit eigenem Wert", "Man fordert oder hält.", "Ein höheres Spiel lohnt nur, wenn es mit dem eigenen Blatt gewinnt. Wer nur überbietet, um dem anderen das Spiel wegzunehmen, verliert mehr als als Gegenspieler.", "zweikampf.eigener.wert"),
  ("Hochzeit mit zwei Sauen", "Genau ein Trumpf, Hochzeit erlaubt.", "Mit zwei Sauen anbieten – aber auch ohne Sau kostet es nichts, wenn keiner annimmt.", "hochzeit.zwei.sauen"),
  ("Hochzeit mit schwachem Blatt ablehnen", "Man wird gefragt.", "Mit dem geschenkten Trumpf weniger als fünf Trümpfe oder kaum Sauen: ablehnen. Der Hochzeiter bringt keinen Trumpf mit.", "hochzeit.ablehnen.schwach"),
  ("Bei der Rückgabe eine Farbe frei machen", "Man hat angenommen.", "Die einzelne Karte einer Farbe zurückgeben, dann sticht man die Farbe später mit Trumpf. Eine Sau behält man lieber.", "hochzeit.zurueckgeben.farbe.frei"),
  ("Sonst klein zurückgeben", "Keine Farbe wird frei.", "Die kleinste Karte ohne Augen zurückgeben, keine Sau und keinen Zehner.", "hochzeit.zurueckgeben.klein"),
  ("Zu schwach: weiter", "Kein Spiel lohnt sich.", "„Weiter“ kostet nichts, und als Gegenspieler hilft man trotzdem mit. Seit die Bots nach Tabelle ansagen, unterscheidet die Regel nichts mehr – gutes Grundwissen.", "ansage.zu.schwach"),
 ]),
 ("Kontra und Re", "Gegen Einzelspiele lohnt ein gut begründetes Kontra am meisten.", [
  ("Kontra gegen ein Einzelspiel", "Solo, Wenz oder Geier.", "Erst, wenn man etwa die halbe Trumpfstärke des Spielers und dazu Sauen hält. Ohne Unter gegen einen Wenz ist Kontra ein Geschenk.", "kontra.gegen.einzelspiel"),
  ("Mit vier Trümpfen Kontra gegen ein Solo", "Solo, Wenz oder Farbwenz; vier Trümpfe, höchstens eine Sau (aus dem Netz).", "Schon etwas unter der halben Trumpfstärke: Trumpflänge stört ein Einzelspiel mehr, als Sauen helfen. Gegen einen sehr guten Alleinspieler weniger sicher.", "kontra.einzel.vier.truempfe"),
  ("Kontra gegen ein Partnerspiel", "Sauspiel oder Hochzeit.", "Nur mit einem Blatt, das selbst ein gutes Sauspiel wäre. Sonst verdoppelt man vor allem den eigenen Verlust.", "kontra.gegen.partnerspiel"),
  ("Re nur mit Reserve", "Gegen das eigene Spiel kam Kontra.", "Re nur mit deutlich mehr, als das Spiel braucht – wer Kontra gibt, hat meist Gründe.", "re.mit.reserve"),
 ]),
 ("Kartenspiel: Spielerpartei", "Trumpf ziehen, dann die Farben heimbringen.", [
  ("Farbe nach dem Trumpf", "Keiner hat mehr Trumpf.", "Jetzt sticht niemand mehr ein: erst Sauen und sichere Farbkarten, dann die Spatzen. Jeder weitere Trumpf wäre verschenkt.", "spieler.farbe.nach.trumpf"),
  ("Trumpf ziehen", "Man kommt heraus, die Gegner können noch Trumpf haben.", "Solange die Gegner Trumpf haben, stechen sie die eigenen Sauen. Trumpf zwingt sie zum Bedienen.", "spieler.trumpf.ziehen"),
  ("Im Solo von oben", "Man hält den höchsten Trumpf im Spiel.", "Der höchste Trumpf ist ein sicherer Stich und zieht jedem Gegner einen Trumpf.", "spieler.solo.von.oben"),
  ("Rufsau nicht selbst suchen", "Sauspiel-Ansager kommt heraus.", "Wer seine Ruffarbe selbst anspielt, zeigt seine Schwäche; Suchen ist Sache der Gegner.", "spieler.rufsau.nicht.selbst.suchen"),
  ("Als Partner Trumpf spielen", "Man hat die Rufsau und kommt heraus.", "Mit Trumpf gibt man sich zu erkennen und hilft dem Ansager beim Ziehen.", "mitspieler.trumpf.spielen"),
  ("Allein: billige Stiche nicht stechen", "Einzelspiel, man kann nicht bedienen, sitzt an dritter oder vierter Stelle, höchstens neun Augen im Stich (aus dem Netz).", "Den billigsten Verlierer abwerfen – eine Farbkarte, die ohnehin keinen Stich macht. Der Trumpf fehlt sonst später zum Ziehen; keine Sau abwerfen.", "spieler.einzel.verlierer.abwerfen"),
  ("Mit dem höchsten Trumpf billige Stiche laufen lassen", "Sauspiel-Ansager, man kann nicht bedienen, höchstens acht Augen, man hält den höchsten Trumpf (aus dem Netz).", "Nicht stechen, sondern den billigsten Verlierer abwerfen. Wer den höchsten Trumpf hat, behält ohnehin die Kontrolle.", "spieler.ruf.verlierer.abwerfen"),
  ("Ohne Ober und Unter klein ziehen", "Einzelspiel, man kommt heraus, zwei Trümpfe oder mehr, aber kein Ober oder Unter (aus dem Netz).", "Mit dem kleinsten Trumpf ziehen, nicht von oben: Der höchste eigene fiele unter einen höheren des Gegners.", "spieler.einzel.klein.ohne.hohe"),
  ("Den letzten Trumpf nicht unter den höheren werfen", "Spielerpartei kommt heraus, ein eigener Trumpf, draußen genau einer, und der ist höher (aus dem Netz).", "Farbe statt Trumpf: eine sichere Sau, sonst die billigste Farbkarte. Den Trumpf behält man zum Stechen einer Farbe.", "spieler.letzter.trumpf.einzeln"),
 ]),
 ("Kartenspiel: Gegenspieler", "Farben spielen, den Spieler zum Stechen zwingen.", [
  ("Keinen Trumpf anspielen", "Man hat Trumpf und Farben.", "Trumpf nimmt dem Spieler die Arbeit ab. Farben zwingen ihn, seine Trümpfe zum Stechen zu verbrauchen.", "gegner.kein.trumpf.anspielen"),
  ("Kurzer Weg lang, langer Weg kurz", "Gegen ein Einzelspiel, man kommt heraus.", "Sitzt der Spieler direkt hinter einem, die lange Farbe spielen; sitzt er als Letzter, die kurze – dann ist man bald frei und sticht vor ihm ein.", "gegner.kurzer.weg.lange.farbe"),
  ("Rufsau suchen", "Sauspiel, die Rufsau ist noch draußen.", "Mit der Ruffarbe zwingt man die Sau heraus, oft in einen kleinen Stich. Nicht mit einer Zehn suchen, die dann verloren ist.", "gegner.rufsau.suchen"),
  ("Sau, solange die Farbe frisch ist", "Man hat eine Sau in einer noch nicht gespielten Farbe.", "Beim ersten Anspielen bedienen meist alle.", "gegner.sau.frisch"),
  ("Direkt hinter dem Spieler vorschmieren", "Gegen ein Einzelspiel an zweiter Stelle; der Spieler spielt leer an, man ist frei und hat keinen Trumpf (aus dem Netz).", "Sau oder Zehn vorschmieren – die beiden Partner hinter einem können den Stich noch holen.", "gegner.einzel.vorschmieren.leer"),
  ("Den höchsten Trumpf aufheben", "Sauspiel, Trumpf angespielt, die Spielerpartei liegt vorn, höchstens elf Augen, man hält den höchsten Trumpf (aus dem Netz).", "Den kleinsten Trumpf zugeben: Der höchste ist ein sicherer Stich, zu schade für einen billigen.", "gegner.hoechsten.trumpf.halten"),
 ]),
 ("Zugeben", "Volle Stiche holen, leere billig verloren geben.", [
  ("Stechen, wenn es sich lohnt", "Gegner vorn, zehn Augen oder mehr im Stich, man sticht sicher.", "Ein voller Stich ist die halbe Miete zum Schneider. Wer ihn sicher holen kann, holt ihn.", "karte.stechen.lohnt"),
  ("Schmieren", "Der Partner hält den Stich sicher.", "Augen dazu: Sau oder Zehn – aber keine Ober oder Unter, die später selbst stechen.", "karte.schmieren"),
  ("Nicht vorschnell schmieren", "Der Partner liegt vorn, hinter einem kann noch ein Gegner stechen.", "Geschmierte Augen, die der Gegner holt, zählen doppelt gegen einen. Lieber billig zugeben.", "karte.nicht.vorschnell.schmieren"),
  ("Abspatzen", "Der Stich ist verloren.", "Einen Spatz ohne Augen zugeben, keine Trümpfe, keine Sauen.", "karte.abspatzen"),
  ("Mit Trumpf abspatzen", "Verloren, aber man darf nur Trumpf geben.", "Den Trumpf mit den wenigsten Augen, bei Gleichstand den schwächsten. Ober und Unter für eigene Stiche aufheben.", "karte.abspatzen.trumpf"),
  ("Farbe frei machen", "Man kann nicht bedienen und schmiert nicht.", "Eine einzelne billige Karte abwerfen – dann ist man frei und sticht später ein.", "karte.farbe.freimachen"),
  ("Hinten billig stechen", "Als Letzter, Gegner vorn, mindestens 14 Augen im Stich.", "Der kleinste Trumpf, der sticht, reicht – niemand kann mehr überstechen. Unter 14 Augen lohnt der Trumpf nicht.", "karte.hinten.billig.stechen"),
 ]),
 ("Bettel und Ramsch", "", [
  ("Im Bettel drunter bleiben", "Man spielt Bettel.", "Heraus mit der niedrigsten Karte; beim Zugeben die höchste, die noch drunter bleibt. So wird man gefährliche Karten gefahrlos los.", "bettel.spieler.drunter"),
  ("Gegen den Bettel klein spielen", "Man spielt gegen einen Bettel.", "Je niedriger die angespielte Karte, desto schwerer bleibt der Spieler drunter. Hohe Karten abwerfen, die kleinen zum Anspielen behalten.", "bettel.gegner.klein"),
  ("Im Ramsch hoch drunter", "Man kann unter dem Stich bleiben.", "Unter einer höheren Karte die eigenen gefährlichen Karten loswerden – Zehner und hohe Karten.", "ramsch.hoch.drunter"),
  ("Durchmarsch verhindern", "Ein anderer hat alle bisherigen Stiche.", "Ein einziger Stich, auch ohne Augen, verhindert den Durchmarsch.", "ramsch.durchmarsch.verhindern"),
 ]),
]

def badge(v, e, u):
    if u == "s": return '<span class="wert wert--selten">zu selten</span>'
    num = f"{v:+.1f}".replace(".", ",").replace("-", "−")
    if u == "n": return f'<span class="wert wert--gut"><b>{num}</b> ct</span>'
    return f'<span class="wert wert--null">kein messbarer Nutzen</span>'

ORDNUNG = {"n": 0, "k": 1, "s": 2}
G = [(n, l, sorted([(t, wann, was, *messung(rid)) for t, wann, was, rid in rs],
                   key=lambda r: (ORDNUNG[r[5]], -(r[3] or 0)))) for n, l, rs in G]

def rule(r):
    t, wann, was, v, e, u = r
    return f'''<article class="regel regel--{u}"><header><h3>{html.escape(t)}</h3>{badge(v,e,u)}</header>
<p class="wann">{html.escape(wann)}</p><p>{html.escape(was)}</p></article>'''

sections = "".join(
  f'<section class="gruppe{" gruppe--klein" if len(rs)<=4 else ""}"><h2>{html.escape(n)}</h2>' + (f'<p class="lead">{html.escape(l)}</p>' if l else '') +
  '<div class="regeln">' + "".join(rule(r) for r in rs) + '</div></section>' for n, l, rs in G)

top = sorted([r for _,_,rs in G for r in rs if r[5]=="n"], key=lambda r: -r[3])[:8]
toprows = "".join(f'<li><span>{html.escape(r[0])}</span><b>{f"{r[3]:+.0f}".replace("-","−")} ct</b></li>' for r in top)

icon = (ROOT/"apps/web/public/icons/icon.svg").read_text()
css = (D/"style.css").read_text()
out = f'''<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Schafkopf – Faustregeln</title><style>{css}</style></head><body>
<section class="cover">
  <div class="cover__icon">{icon}</div>
  <p class="cover__kicker">Schafkopf · Trainer Max Weber</p>
  <h1 class="brand">Die Faustregeln</h1>
  <p class="cover__sub">{sum(len(rs) for _,_,rs in G)} Regeln für Ansage, Kontra und Kartenspiel – jede mit gemessenem Wert in Cent</p>
  <div class="cover__box">
    <h2>Die wertvollsten Regeln</h2>
    <ol class="top">{toprows}</ol>
  </div>
  <p class="cover__foot">Stand 06.12.2026 · dorfbub.github.io/schafkopf</p>
</section>
<main class="papier"><section class="intro">
  <h2>So ist gemessen</h2>
  <p>Jede Regel wurde in 20 000 simulierten Spielen geprüft. Immer wenn eine Regel greift, wird das Spiel zweimal zu Ende gespielt – mit denselben Karten: einmal befolgt man die Regel, einmal nimmt man die beste andere Möglichkeit. Der <b>Wert</b> ist, was das Befolgen im Schnitt mehr einbringt, in Cent beim Standardtarif (Sauspiel 10&nbsp;ct). Höchstens 1500 Fälle je Regel.</p>
  <div class="legende">
    <span class="wert wert--gut"><b>+12,0</b> ct</span> sicher nützlich (mehr als zwei Standardfehler über null)
    <span class="wert wert--null">kein messbarer Nutzen</span> gutes Grundwissen, aber im Rauschen
    <span class="wert wert--selten">zu selten</span> kam in den Simulationen kaum vor
  </div>
  <p class="hinweis">Die Mitspieler in der Simulation sind Bots, keine Menschen. Gegen Menschen, die Zeichen lesen und bluffen, können einzelne Werte anders ausfallen.</p>
</section>
{sections}
<section class="gruppe gruppe--klein gestrichen"><h2>Gestrichen</h2><div class="regeln">
<article class="regel"><header><h3>Kurze Ruffarbe rufen</h3><span class="wert wert--neg">−13,6 ct</span></header><p>In jeder Fassung (kürzeste, längste, ohne Zehn, nach Tabelle) gemessen ein Verlust. Welche Sau man ruft, hängt von zu vielem zugleich ab – das entscheidet die Rechnung besser als eine Faustregel.</p></article>
<article class="regel"><header><h3>Partner mit kleinem Trumpf absichern (aus dem Netz)</h3><span class="wert wert--null">kein messbarer Nutzen</span></header><p>Liegt der Partner unsicher vorn und man hält nicht den höchsten Trumpf, mit dem kleinsten Trumpf absichern. Gemessen knapp unter der Schwelle (+1,7 ± 0,9 ct je Fall) – vermutlich nützlich, aber zu klein, um es sicher zu sagen.</p></article>
<article class="regel"><header><h3>Hochzeit mit viel Trumpf annehmen</h3><span class="wert wert--neg">−1,7 ct</span></header><p>Auch mit strengeren Bedingungen nie messbar besser als Ablehnen. Max rät zum Annehmen nur noch, wenn die Rechnung es im Einzelfall zeigt.</p></article>
</div></section>
</main></body></html>'''
(D/"faustregeln.html").write_text(out)
print("ok", sum(len(rs) for _,_,rs in G))
