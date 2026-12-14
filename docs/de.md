# Nice G.O.

Nice G.O. Garagentore: öffnen, schließen, Status, Licht

Diese Integration verbindet Gladys mit der **Nice G.O.-Cloud**, dem Dienst hinter der Nice G.O.-App. Sie liest und steuert die Garagentore deines Kontos. Sie arbeitet über das Internet: Es gibt keine lokale Verbindung.

## Installation

1. Öffne in Gladys **Integrationen** und dann den Store für externe Integrationen.
2. Suche **Nice G.O.** und klicke auf **Installieren**.
3. Warte, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Öffne den Reiter **Konfiguration** der Integration:

- **E-Mail** und **Passwort**: die deines Nice G.O.-Kontos (das der Nice G.O.-App). Das Passwort dient nur der Anmeldung und wird nie in die Logs geschrieben.
- **Aktualisierungsintervall (s)**: wie oft die Tore aus der Cloud gelesen werden (mindestens 60 s, standardmäßig 60).

Speichere und nutze dann **Verbindung testen**: Die Meldung zeigt, wie viele Garagentore gefunden wurden oder warum die Anmeldung fehlschlug.

## Verwendung

Öffne **Erkennung** und füge die Garagentore deines Kontos hinzu. Jedes Tor wird ein Gladys-Gerät mit:

- **Tor**: offen (1) / geschlossen (0). Ein Tor, das sich öffnet oder schließt, gilt als offen (es ist nicht mehr geschlossen). Ein gesendeter Wert öffnet oder schließt das Tor.
- **Licht**: das Licht des Tors, falls es eines hat.

Die Zustände werden im gewählten Intervall aktualisiert und einige Sekunden nach jedem Befehl.

## Szenen und Dashboards

**Auslöser**

- _Zustand eines Garagentors geändert_: ein Tor öffnet sich, ist offen, schließt sich oder ist geschlossen. Filter nach Tor und neuem Zustand; Variablen: Name des Tors, neuer Zustand, vorheriger Zustand.
- _Garagentor online oder offline_: ein Tor hat die Verbindung zur Cloud verloren oder wiederhergestellt.

**Aktionen**

- _Garagentor öffnen_, _Garagentor schließen_ und _Licht des Garagentors_ (an / aus). Jede liefert `sent`.
- _Status eines Garagentors lesen_: liefert `status` (open, closed, opening, closing), `light` und `online` für die folgenden Aktionen der Szene.

**Dashboard-Widget** _Garagentor_: wähle ein Tor; es zeigt Zustand, Verbindung, das Licht live und die Tasten zum Öffnen (mit Bestätigung), Schließen und Schalten des Lichts.

## Grenzen

Die Nice G.O.-Cloud ist keine öffentliche API: Nice kann sie ohne Vorankündigung ändern. Die Befehle laufen über das Internet und funktionieren nicht mehr, wenn deine Verbindung oder die Cloud ausfällt.

## Hilfe

Eine Frage oder ein Problem? Frag im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffne ein Issue im [GitHub-Repository](https://github.com/gboulvin/gladys-nice-g-o/issues).
