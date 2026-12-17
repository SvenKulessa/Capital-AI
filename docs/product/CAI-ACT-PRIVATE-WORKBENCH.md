# CAI-ACT privater Workbench (lokaler Kandidat)

Der private Workbench steht neben dem bisherigen CAI-ACT-Pfad. Er registriert **einen** lokalen MCP-Startwerkzeug-Eintrag, keine öffentliche HTTP-Route und keine zusätzlichen Providerrechte. Der bestehende ChatGPT-Eintrag, der öffentliche MCP-Katalog und die Website bleiben unverändert. Im neuen Workbench ist kein M365-Werkzeug oder -Reiter enthalten.

- **Prompt Intelligence:** Formular mit editierbarem Prompt-Entwurf und Pflichtfeldprüfung. Freitext wird nur im lokalen Widget gehalten, nie in einen MCP-Aufruf, Browser-Speicher oder einen Provider übertragen. Die Prüfung misst Vollständigkeit, keine inhaltliche Qualität.
- **Enterprise Blueprint:** nutzt den bestehenden Enterprise-Blueprint-Generator und seinen festen Quellstand für drei Architekturprofile. Der lokale Entwurf verbindet Ziel, Scope, Nachweisreferenz, Abnahmekriterium und Rückweg. Der Katalog-Snapshot belegt keine aktuelle Runtime oder kommerzielle Freigabe.
- **Action Intelligence (Evidence First):** legt einen lokalen Plan mit Nachweisprüfung zuerst an. Fehlende Angaben blockieren die Planung. Bearbeitete Eingaben verwerfen vorherige Entwürfe. Eingegebene Referenzen bleiben ungeprüft; nachgelagerte Schritte sind keine Ausführung, Freigabe oder Zustellung.
- **Update Manager:** verwendet die bestehende Reconciliation. Stdio liefert den lokal berechneten UI-, Tool-Schema- und Katalog-SHA256. Ohne zugelassene Release-/CI-, Render- und separat geprüfte ChatGPT-Host-Evidence bleibt der Status `RELEASE_NOT_PROVEN`, nie `CURRENT`. Keine automatische Aktualisierung oder Änderung der installierten Verbindung.
- **Enterprise Scorer:** führt die bestehende, SHA256-gepinnte Capital-AI-Lernmethodik mit synthetischen Eingaben aus. Ein Gesamtwert erscheint nur bei allen Faktoren. Fehlende Werte werden nicht zu null. Keine Live-Kurse, Anlageempfehlung oder Ranking-Freigabe.
- **Oberfläche:** freigegebenes, SHA256-gepinntes CAI-ACT-Icon; HTML-Ressource mit eigenem SHA256 und geschlossener CSP. Der MCP Apps- und ChatGPT-Kompatibilitätsverweis zeigen auf dieselbe Ressource.

Lokal mit Node 24 (oder einer Node-Version mit `node:module.stripTypeScriptTypes`):

```sh
node --test packages/eif-product/cai-act-private-workbench.test.mjs
node packages/eif-product/cai-act-private-workbench.mjs --local-private-preview
```

Stdio-Host: initialisieren, `notifications/initialized`, Werkzeug `cai_act_open_private_workbench` ohne Argumente öffnen. Das ist **keine** Remote-Host-Anbindung. Vor einem ChatGPT-Wechsel müssen ein zugelassener authentifizierter Private-Host-Pfad sowie echte Einbettung und Navigation separat abgenommen werden. Keine neue Installation, kein Austausch des bestehenden MCP-Endpunkts oder Deployment aus diesem PR.

## Optional: hosted private ChatGPT connection

The rendered app can also be offered through the existing protected CAI-ACT MCP transport. The public planning endpoint is unchanged. The hosted catalog is disabled unless `CAI_ACT_PRIVATE_WORKBENCH_ENABLED=true`. The admitted Supabase subject must match the existing `CAPITAL_AI_RENDER_OWNER_USER_ID`; the normal issuer, audience, registered client, session, scope and fresh consent checks remain mandatory. No change to OAuth grants or automatic execution is made by this feature.

Keep the flag off through CI and deployment evidence checks. Verify the non-owner and anonymous paths remain closed. Use a private ChatGPT app with its supported OAuth flow and the exact registered redirect; never use the public endpoint or a tunnel for this catalog. Read deployment independently from ChatGPT host evidence. The Update Manager does not assert CURRENT without independent release, deployment and host evidence.

Rollback: turn off the feature flag and confirm the hosted catalog no longer advertises the tool or its resource. The existing diagnostic connection and public planning tools are unaffected.
