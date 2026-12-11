# Urlaubsplaner

Persönlicher Urlaubsplaner für 2027 bis 2030. Die Anwendung speichert ganze und halbe Urlaubstage
sowie Überstunden pro Benutzer und Kalenderjahr in Cloudflare D1.

## Stack

- pnpm Workspaces
- React 19 + Vite
- Hono auf Cloudflare Workers
- Better Auth mit E-Mail/Passwort
- Drizzle ORM
- Cloudflare D1
- Cloudflare Workers Static Assets

Frontend, Auth-Endpoints und API werden unter derselben Domain bereitgestellt. Dadurch bleiben
Session-Cookies same-site und es ist keine CORS-Konfiguration erforderlich.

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
pnpm install
cp .dev.vars.example .dev.vars
pnpm db:migrate
```

Setze in `.dev.vars` einen zufälligen Wert mit mindestens 32 Zeichen für
`BETTER_AUTH_SECRET`.

`BETTER_AUTH_URL` ist lokal nicht erforderlich und sollte dort entfernt werden, damit
Passwort-Reset-Links denselben lokalen Origin wie die aktuell geöffnete Anwendung verwenden.
In Produktion kann die Variable für eine feste Custom Domain gesetzt werden.

Für „Passwort vergessen“ sind zusätzlich ein Resend-API-Schlüssel und eine verifizierte
Absenderadresse erforderlich:

```env
RESEND_API_KEY=re_...
RESET_EMAIL_FROM=Urlaubsplaner <noreply@example.com>
```

In Produktion werden diese Werte als verschlüsselte Worker-Secrets gesetzt. Ohne sie bleibt
der Ablauf sichtbar, meldet aber nachvollziehbar, dass der E-Mail-Dienst nicht konfiguriert ist.

Die E-Mail enthält direkt die öffentliche Frontend-URL (`/reset-password?token=…`). Der
Benutzer wird deshalb nicht zuerst zu einem Better-Auth-API-Endpunkt gesendet.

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
pnpm build
```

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

3. Das Better-Auth-Geheimnis als Worker-Secret in Cloudflare setzen:

   ```bash
   pnpm exec wrangler secret put BETTER_AUTH_SECRET
   ```

   Alternativ im Cloudflare-Dashboard unter **Workers & Pages → vacation-planner →
   Settings → Variables and Secrets** ein verschlüsseltes Secret namens
   `BETTER_AUTH_SECRET` als **Secret** anlegen. Nicht als normale Variable und nicht in
   `wrangler.toml` oder eine GitHub-Variable eintragen.

   Dafür einen zufälligen Wert mit mindestens 32 Zeichen verwenden, zum Beispiel:

   ```bash
   openssl rand -base64 32
   ```

4. Die E-Mail-Zustellung für die Passwortzurücksetzung als Secrets konfigurieren:

   ```bash
   pnpm exec wrangler secret put RESEND_API_KEY
   pnpm exec wrangler secret put RESET_EMAIL_FROM
   ```

   `RESET_EMAIL_FROM` muss eine bei Resend verifizierte Absenderadresse verwenden.

5. Migrationen auf die Remote-Datenbank anwenden:

   ```bash
   pnpm db:migrate:remote
   ```

6. Den Worker einmalig lokal deployen oder in Cloudflare Workers Builds mit dem
   GitHub-Repository verbinden:

   ```bash
   pnpm deploy
   ```

Für Workers Builds lauten die Standardbefehle:

- Install: `pnpm install --frozen-lockfile`
- Build: `pnpm build`
- Deploy: `pnpm exec wrangler deploy`

Der Worker liefert sowohl die React-Dateien als auch die API aus. Ein separates
Pages-Projekt ist nicht nötig. `BETTER_AUTH_URL` kann in Produktion optional als Worker-Variable
gesetzt werden, wenn eine feste Custom Domain verwendet werden soll; ohne sie wird die
Ursprungs-Domain des Requests verwendet.

## Schema ändern

Die Datenbanktabellen sind in
[`packages/database/src/schema.ts`](packages/database/src/schema.ts) definiert. Nach einer
Schemaänderung:

```bash
pnpm db:generate
pnpm db:migrate
pnpm db:migrate:remote
```
