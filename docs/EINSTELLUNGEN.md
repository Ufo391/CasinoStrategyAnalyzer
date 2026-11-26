# Einstellungen

Erreichbar über das Zahnrad oben rechts (`#einstellungen`). Alle Werte werden im Browser gespeichert (localStorage, Schlüssel `casino-sim:settings`).

## Hintergrundmusik (YouTube)
- Eingabe eines YouTube-Links, austauschbar: neuen Link eintragen und „Übernehmen und abspielen“, oder „Entfernen“.
- Erkannte Formen: `youtube.com/watch?v=…`, `youtu.be/…`, `/shorts/…`, `/live/…`, `/embed/…`, YouTube Music, `m.youtube.com`, `youtube-nocookie.com`, Playlists (`list=…`) und die reine Video-ID. Eine Startzeit (`t=90`, `t=1m30s`) wird übernommen. Andere Seiten werden abgelehnt.
- Ein einzelnes Video läuft in Schleife. Eine Playlist läuft als Playlist, ebenfalls in Schleife. YouTube-Mixe (`list=RD…`) lassen sich über die API nicht zuverlässig laden; dann läuft nur das Video aus dem Link.
- Die Musik läuft in allen Bereichen weiter. Das Notensymbol im Kopf schaltet sie an und aus.
- „Video anzeigen“ blendet den Player unten rechts ein. Ohne die Option liegt er unsichtbar außerhalb des Bildschirms.
- „Nach dem Neuladen beim ersten Klick weiterspielen“: Browser erlauben Ton erst nach einer Nutzeraktion. Lief die Musik beim Schließen, startet sie beim ersten Klick wieder.
- Auf iPhone und iPad muss das Video eventuell einmal direkt im Player angetippt werden.
- Fehlermeldungen: Video nicht gefunden oder privat, Einbetten durch den Rechteinhaber verboten, YouTube nicht erreichbar (offline oder Blocker).
- Datenschutz: Der YouTube-Player wird erst geladen, wenn Musik abgespielt wird. Dabei gehen Daten wie die IP-Adresse an YouTube/Google.

## Soundeffekte
- Kurze Sounds im manuellen Modus nach jedem Spin: aufsteigendes Dur-Arpeggio bei Gewinn, zwei fallende gedämpfte Töne bei Verlust, nichts bei ±0.
- Maßgeblich ist die Summe aller Wetten des Spins (`payout`).
- Erzeugt mit der Web Audio API, ohne Audiodateien. Probehören über „Gewinn anhören“ und „Verlust anhören“.

## Lautstärke
- Zwei getrennte Regler (0–100 %, 0 = stumm): **Soundeffekte** und **Musik**. Die Werte werden gespeichert.
- Beide Regler gibt es in den Einstellungen und direkt im manuellen Modus über dem Tisch. Alle Regler zeigen denselben Wert; eine Änderung an einer Stelle gilt überall.
- Am Tisch schaltet das Häkchen vor „Effekte“ die Soundeffekte an oder aus. Der Musik-Regler erscheint dort, sobald ein YouTube-Link gesetzt ist, mit einer Taste für Abspielen/Pause.
- Beim Loslassen des Effekt-Reglers ertönt eine kurze Hörprobe. Die Musik-Lautstärke ändert sich sofort beim Ziehen.

## Daten im Browser
Alles, was gespeichert oder hochgeladen wird, bleibt im Browser auf dem Gerät: eigene Strategien, Parameter, Einstellungen, Vergleichsliste, manuelle Session. Es wird nichts an GitHub oder einen anderen Server geschickt. GitHub Pages liefert nur die Dateien der Seite aus und kann nichts entgegennehmen. Details in [ARCHITEKTUR.md](ARCHITEKTUR.md).
