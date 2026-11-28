# Einstellungen

Erreichbar über das Zahnrad oben rechts (`#einstellungen`). Alle Werte werden im Browser gespeichert (localStorage, Schlüssel `casino-sim:settings`).

## Hintergrundmusik (YouTube)
- **Mehrere Links, einer aktiv:** Unter „Hinzufügen“ einen YouTube-Link und optional einen Namen eintragen. Die Liste zeigt alle gespeicherten Titel; genau einer ist aktiv (markiert). Ein Tipp auf einen anderen Titel macht ihn aktiv und spielt ihn sofort, so lässt sich schnell wechseln. Der Mülleimer entfernt einen Titel; war er aktiv, stoppt die Musik. Der erste hinzugefügte Titel wird gleich aktiv und spielt. Ohne Namen übernimmt der aktive Titel den Videotitel von YouTube, sobald er läuft.
- „Abspielen“/„Pause“ startet und hält den aktiven Titel an.
- Ein einzelner Link aus Versionen vor 0.5 wird beim ersten Start als erster Titel übernommen.
- Erkannte Formen: `youtube.com/watch?v=…`, `youtu.be/…`, `/shorts/…`, `/live/…`, `/embed/…`, YouTube Music, `m.youtube.com`, `youtube-nocookie.com`, Playlists (`list=…`) und die reine Video-ID. Eine Startzeit (`t=90`, `t=1m30s`) wird übernommen. Andere Seiten werden abgelehnt.
- Ein einzelnes Video läuft in Schleife. Eine Playlist läuft als Playlist, ebenfalls in Schleife. YouTube-Mixe (`list=RD…`) lassen sich über die API nicht zuverlässig laden; dann läuft nur das Video aus dem Link.
- Die Musik läuft in allen Bereichen weiter. Das Notensymbol im Kopf schaltet sie an und aus.
- „Video anzeigen“ blendet den Player unten rechts ein. Ohne die Option liegt er unsichtbar außerhalb des Bildschirms.
- „Nach dem Neuladen beim ersten Klick weiterspielen“: Browser erlauben Ton erst nach einer Nutzeraktion. Lief die Musik beim Schließen, startet sie beim ersten Klick wieder.
- Auf iPhone und iPad muss das Video eventuell einmal direkt im Player angetippt werden.
- Fehlermeldungen: Video nicht gefunden oder privat, Einbetten durch den Rechteinhaber verboten, YouTube nicht erreichbar (offline oder Blocker).
- Datenschutz: Der YouTube-Player wird erst geladen, wenn Musik abgespielt wird. Dabei gehen Daten wie die IP-Adresse an YouTube/Google.

## Soundeffekte
- Kurze Sounds in Play:
  - **Jeton setzen:** kurzes Klacken wie ein Jeton auf Filz.
  - **Jeton entfernen:** weiches, aufwärts gleitendes Wusch (Antippen im Entfernen-Modus, Mülleimer, Rückgängig, × in der Wettliste).
  - **Gewinn:** aufsteigendes Dur-Arpeggio, wenn die Summe des Spins im Plus ist.
  - **Verlust:** zwei fallende, gedämpfte Töne bei einem Minus. Bei ±0 bleibt es still.
- Im Simulator und im Optimizer:
  - **Start:** kurzer, aufsteigender Doppelton beim Start einer Simulation, Fortsetzung oder Optimierung.
  - **Abbruch:** kurzer, fallender Ton bei Abbruch oder Fehler.
  - **Fertig:** kleine Fanfare aus drei Tönen mit hellem Glanz, wenn die Berechnung erfolgreich fertig ist, auch wenn gerade ein anderer Bereich offen ist.
- Browser erlauben Ton erst nach einer Nutzeraktion; der Start-Klick schaltet die Ausgabe frei, damit der Fertig-Ton später auch ohne Klick erklingt.
- Erzeugt mit der Web Audio API, ohne Audiodateien. Jeder Sound lässt sich über die Tasten in der Karte „Soundeffekte“ probehören.

## Lautstärke
- Zwei getrennte Regler (0–100 %, 0 = stumm): **Soundeffekte** und **Musik**. Die Werte werden gespeichert.
- Beide Regler und der Schalter „Soundeffekte“ stehen nur hier in den Einstellungen. Musik lässt sich zusätzlich über das Notensymbol im Kopf starten und anhalten.
- Beim Loslassen des Effekt-Reglers ertönt eine kurze Hörprobe. Die Musik-Lautstärke ändert sich sofort beim Ziehen.

## Jetons
- Liste aller Jetons mit Farbe, Wert und Art (Standard oder eigener).
- **Aktiv/inaktiv:** Nur aktive Jetons erscheinen in Play in der Jeton-Auswahl. Mindestens ein Jeton bleibt aktiv. Wird der gerade gewählte Jeton abgeschaltet, wählt der Tisch automatisch die 10 (oder den ersten aktiven Jeton).
- **Hinzufügen:** Wert eingeben (z. B. 2,5 oder 50). Der neue Jeton ist aktiv und bekommt zufällig eine typische Casino-Farbe, bevorzugt eine, die noch kein Jeton hat. Höchstens 16 Jetons, Werte mit höchstens zwei Nachkommastellen, jeder Wert nur einmal.
- **Löschen:** Eigene Jetons über den Mülleimer in ihrer Zeile. Die Standard-Jetons (1, 5, 10, 25, 100, 500) lassen sich nur abschalten.
- Auf dem Tisch hat jede Wette die Farbe des passenden Jetons (auch eines inaktiven); bei krummen Beträgen die des größten Jetons darunter.
- Gespeichert im Browser unter `casino-sim:manualChips` (alle Jetons mit Wert, Farbe und Aktiv-Zustand).

## Debug
- Schalter **„Debug-Funktionen anzeigen“** (Standard: aus). Nur wenn er an ist, erscheinen im Simulator der Abschnitt „Erweitert“ (Ergebnisse vorgeben, Verlauf aufzeichnen) und in Play die Karte „Debug“.
- Ist er aus, wirken auch früher eingetragene Vorgaben nicht: Der Simulator ignoriert die Folge, Play leert die Warteschlange. So kann kein unsichtbarer Debug-Wert ein Ergebnis verfälschen.
- Gespeichert in `casino-sim:settings` (`debugEnabled`).

## Daten im Browser
Alles, was gespeichert oder hochgeladen wird, bleibt im Browser auf dem Gerät: eigene Strategien, Parameter, Einstellungen, Vergleichsliste mit gespeicherten Sessions, manuelle Session. Es wird nichts an GitHub oder einen anderen Server geschickt. GitHub Pages liefert nur die Dateien der Seite aus und kann nichts entgegennehmen. Details in [ARCHITEKTUR.md](ARCHITEKTUR.md).
