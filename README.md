# Urlaubsplaner

Persönlicher Urlaubsplaner für 2027 bis 2030. Die Anwendung speichert ganze und halbe Urlaubstage
sowie Überstunden und unbezahlten Urlaub pro Kalenderjahr in Cloudflare D1.

Unbezahlter Urlaub wird unabhängig vom Urlaubsguthaben gebucht. Unter **Einstellungen** kann
ein persönlicher Euro-Betrag pro vollem Tag für das ausgewählte Jahr gespeichert werden. Die
Jahresübersicht zeigt die Kosten der gebuchten unbezahlten Tage im aktiven Kalender; halbe Tage
zählen zum halben Satz. Der Satz gilt für alle Kalender dieses Jahres und bleibt auch bei
gemeinsamen Kalendern privat. Gebuchte Tage selbst sind für Kalender-Mitglieder sichtbar.

## Stack

- pnpm Workspaces
- React 19 + Vite
- Hono auf Cloudflare Workers
- Zentraler Better-Auth-Login unter `auth.imantas.de`
- Drizzle ORM
- Cloudflare D1
- Cloudflare Workers Static Assets

Die App enthält keine Auth-Datenbanklogik mehr. Das Frontend liest die zentrale Better-Auth-Session
mit dem host-only Cookie auf `auth.imantas.de`, tauscht sie gegen ein kurzlebiges JWT und sendet
dieses an die Planner-API. Die Planner-API prüft Signatur, Issuer, Audience und Ablauf über JWKS.

## Designrichtlinien

- Die UI verwendet die zentralen Farbvariablen in `apps/web/src/styles.css`: warme Cremeflächen,
  weicher Waldgrün-Text, Salbeigrün für Aktionen sowie Orange, Gold und Blau für Akzente.
- Dekorative Kreise im Hintergrund müssen immer scharfe, klare Kanten haben. Keine `blur()`-Filter,
  verschwommenen Hintergründe oder weichen Glow-Effekte für diese Kreise verwenden.
- Mobile Ansichten dürfen niemals horizontal über die Viewport-Breite hinausragen.
- Farben für Text und UI-Komponenten müssen weich wirken und gleichzeitig ausreichenden
  WCAG-AA-Kontrast zu ihrem Hintergrund besitzen.

## Lokal entwickeln

Voraussetzungen: Node.js 22 oder neuer und pnpm.

```bash
export NODE_AUTH_TOKEN=github_personal_access_token # GitHub Token mit read:packages
pnpm install
cp .dev.vars.example .dev.vars
pnpm db:migrate
```

Die gemeinsam genutzten `@desrius/*`-Pakete kommen aus GitHub Packages; alle Drittanbieter-Pakete
bleiben im normalen npm-Registry. Das Token darf nicht committed werden.

Für lokale Auth-Entwicklung muss zusätzlich der Service aus `imantas-platform/services/auth`
unter `http://localhost:8788` laufen. `VITE_AUTH_URL=http://localhost:8788` aktiviert ihn im
Frontend. In Produktion ist kein Secret für die Planner-App erforderlich; Auth-Secrets liegen
ausschließlich im zentralen Auth-Service.

Vor dem öffentlichen Start werden die vorhandenen `user`- und `account`-Datensätze aus der
Planner-Datenbank in den Auth-Dienst übertragen. Dadurch bleibt die vorhandene Better-Auth-User-ID
und der Passwort-Hash erhalten. Beim ersten zentralen Login wird diese identische User-ID sicher
an den lokalen Benutzer angehängt. Eine bloße E-Mail-Übereinstimmung reicht nicht aus.
Neue Benutzer erhalten direkt die Plattform-ID als lokalen Primärschlüssel.

Starte API und Frontend in zwei Terminals:

```bash
pnpm dev:api
```

```bash
pnpm dev:web
```

Die React-App läuft unter `http://localhost:5173` und leitet `/api` an den Worker unter
`http://localhost:8787` weiter.

Prüfungen:

```bash
pnpm typecheck
pnpm test
pnpm build
```

Die Tests benötigen Node.js 26 (TypeScript-Type-Stripping und SQLite).

## Cloudflare kostenlos einrichten

1. Bei Cloudflare anmelden und Wrangler einmalig autorisieren:

   ```bash
   pnpm exec wrangler login
   ```

2. Eine D1-Datenbank anlegen:

   ```bash
   pnpm exec wrangler d1 create vacation-planner
   ```

   Die ausgegebene `database_id` in [wrangler.toml](wrangler.toml) eintragen. Die ID ist
   kein Geheimnis und darf im öffentlichen Repository liegen.

3. Migrationen auf die Remote-Datenbank anwenden:

   ```bash
   pnpm db:migrate:remote
   ```

   Alle Migrationen, einschließlich `0003_personal_year_settings.sql`, müssen vor dem Deploy
   angewendet werden.

4. Den Worker einmalig lokal deployen oder in Cloudflare Workers Builds mit dem
   GitHub-Repository verbinden:

   ```bash
   pnpm run deploy
   ```

Für Workers Builds lauten die Standardbefehle:

- Install: `pnpm install`
- Build: `pnpm build`
- Deploy: `pnpm exec wrangler deploy`

Der Worker liefert sowohl die React-Dateien als auch die API aus. Ein separates
Pages-Projekt ist nicht nötig. `AUTH_URL` zeigt auf den zentralen Auth-Service und muss öffentlich
erreichbar sein.

## Schema ändern

Die Datenbanktabellen sind in
[`packages/database/src/schema.ts`](packages/database/src/schema.ts) definiert. Nach einer
Schemaänderung:

```bash
pnpm db:generate
pnpm db:migrate
pnpm db:migrate:remote
```

## Gemeinsame Kalender

Die Kollaborationsentscheidungen, Berechtigungen, Konfliktstrategie und bewussten Grenzen sind in
[SHARED_CALENDARS.md](SHARED_CALENDARS.md) dokumentiert.

Rollout für die gemeinsame-Kalender-Funktion:

```bash
pnpm install
pnpm typecheck
pnpm build
pnpm db:migrate:remote
pnpm run deploy
```

Die Remote-Migration muss vor dem Deploy ausgeführt werden, damit die neue API keine fehlenden
Tabellen vorfindet. Danach:

1. Im Planner **Kalender verwalten** öffnen.
2. Einen gemeinsamen Kalender erstellen.
3. Eine Person per E-Mail als `Bearbeiten` oder `Nur ansehen` einladen.
4. Die Person meldet sich mit genau dieser E-Mail-Adresse an und nimmt die Einladung im selben
   Dialog an.

Bei einer parallelen Änderung zeigt die Anwendung bewusst einen Konflikt und bietet **Neu laden**
an, statt die neuere Version still zu überschreiben.
