# Gemeinsame Kalender

## Ziel

Jede Person behält einen privaten persönlichen Kalender und kann zusätzliche Kalender für Familie,
Reisen oder andere Gruppen erstellen. Ein gemeinsamer Kalender hat explizite Mitglieder und wird
serverseitig wie eine eigene kleine Datenmandantengrenze behandelt.

Die gesamte Planung eines gemeinsamen Kalenders wird geteilt: Buchungen, Notizen, Jahrseinstellungen
und Kontostände. Der persönliche Kostensatz für unbezahlten Urlaub ist davon ausgenommen und
wird pro Benutzer und Jahr getrennt gespeichert. Es gibt bewusst keine versteckte Teilfreigabe einzelner Notizen. Persönliche
Kalender können nicht geteilt werden.

## Berechtigungsmodell

| Rolle | Lesen | Bearbeiten | Einladen / widerrufen |
|---|---:|---:|---:|
| `owner` | ja | ja | ja |
| `editor` | ja | ja | nein |
| `viewer` | ja | nein | nein |

Nur Mitgliedschaften in `calendar_member` erlauben den Zugriff. Eine Kalender-ID ist daher kein
Zugriffsgeheimnis. Einladungen werden an eine normalisierte E-Mail-Adresse gebunden, laufen nach
14 Tagen ab und können vor Annahme widerrufen werden. Die Annahme ist nur in der zugehörigen
angemeldeten Identität möglich.

Persönliche Kalender werden bei der Migration pro bestehendem Benutzer angelegt. Neue Benutzer
erhalten ihren persönlichen Kalender beim ersten Zugriff. Bestehende `vacation_plan`-Dokumente
werden vollständig in den persönlichen Kalender kopiert.

## Datenmodell

- `calendar`: Name, Eigentümer, privat/gemeinsam und Zeitstempel.
- `calendar_member`: Mitglied, Rolle und Beitrittszeitpunkt.
- `calendar_invitation`: E-Mail, Rolle, Ablauf sowie Annahme/Widerruf.
- `calendar_year`: JSON-Plan pro Kalender und Jahr, Revision und letzter Autor.
- `calendar_audit`: Revision, Autor und die betroffenen Datumswerte.

Das jahrweise JSON bleibt vorerst die einfachste passende Repräsentation: ein Kalenderjahr enthält
wenige hundert Einträge und wird im Client als Einheit geladen und validiert. Für hohe Schreiblast,
Feinberechtigungen pro Feld oder Live-Presence wäre eine Normalisierung in einzelne Tagesereignisse
der nächste Schritt.

## Paralleles Bearbeiten

Die Umsetzung verwendet **optimistische Nebenläufigkeitskontrolle (OCC)**:

1. Der Client lädt `revision`.
2. Ein Schreibzugriff sendet diese Revision mit.
3. Die API aktualisiert nur, wenn die gespeicherte Revision noch gleich ist.
4. Ein paralleler Schreibzugriff erhält HTTP `409 Conflict` und kann die neueste Version laden.

Dadurch geht ein älterer kompletter Plan niemals still an Stelle einer neueren Version verloren.
Der Konflikt wird als „Neu laden“ in der Oberfläche sichtbar. Das ist für kleine persönliche und
familiäre Kalender ausreichend und braucht kein komplexes Echtzeitprotokoll.

### Übliche Alternativen

- **Last write wins:** einfach, aber verliert parallele Änderungen und ist deshalb hier ungeeignet.
- **Operationen/CRDT:** ermöglicht Echtzeit- und Offline-Merge pro Feld, ist aber für dieses Produkt
  deutlich komplexer.
- **Pessimistisches Sperren:** vermeidet Konflikte, blockiert aber einen Kalender während längerer
  Bearbeitungsphasen und skaliert schlecht über Browser-Tabs.
- **Optimistisches Sperren:** passt zum Produkt: kurz, robust und leicht verständlich.

## Nachvollziehbarkeit

Jede erfolgreiche Revision speichert `updated_by_user_id`. Der Audit-Eintrag enthält zusätzlich die
konkret geänderten Datumsschlüssel. In gemeinsamen Kalendern zeigt die UI den letzten Autor und im
Tagesblatt den Verlauf für dieses Datum. Änderungen an Kontoständen oder Jahressettings werden
durch die Revision und den letzten Autor erkannt, aber keinem einzelnen Tag zugeordnet.

Die Audit-Daten werden derzeit nicht als permanent anonymes Compliance-Protokoll behandelt. Bei
einer produktiven Datenschutz- oder Beweisanforderung müssten Aufbewahrung, Export und Löschung
separat festgelegt werden.

## Bewusste Grenzen

- Keine Live-Presence, Cursor oder Sofortsynchronisation; geöffnete Tabs sehen Änderungen beim
  nächsten Speichern/Neuladen.
- Konflikte werden nicht automatisch zusammengeführt. Der Nutzer lädt die neue Version.
- Keine Übertragung eines Eigentümerrechts.
- Mitglieder können sich in dieser Ausbaustufe noch nicht selbst entfernen; Rollenänderung,
  Entfernung und Löschung gemeinsamer Kalender sind Folgearbeiten.
- Einladungen erzeugen keine E-Mail. Die eingeladene Person sieht die Einladung nach Anmeldung mit
  genau derselben E-Mail-Adresse.
- Die Freigabe über ein öffentliches, anonymes Link ist nicht Teil dieses Modells.

## Erweiterungspfad

Falls später gleichzeitige Änderungen häufig werden, sollten Schreibvorgänge in kleine Befehle wie
`setBooking(date, value)` und `setNote(date, value)` zerlegt werden. Diese Operationen können mit
einer Feldrevision kollisionsfrei pro Datum laufen. Für echtes Live-Editing wären WebSocket/DO-Sitzungen
oder CRDTs sinnvoll. Beides ist erst nach gemessener Nachfrage gerechtfertigt.
