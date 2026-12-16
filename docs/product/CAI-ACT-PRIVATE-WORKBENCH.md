# CAI-ACT privater Workbench (lokaler Kandidat)

Der private Workbench steht neben dem bisherigen CAI-ACT-Pfad. Er registriert **einen** lokalen MCP-Startwerkzeug-Eintrag, keine öffentliche HTTP-Route und keine zusätzlichen Providerrechte. Der bestehende ChatGPT-Eintrag, der öffentliche MCP-Katalog und die Website bleiben unverändert. Im neuen Workbench ist kein M365-Werkzeug oder -Reiter enthalten.

- **Prompt Intelligence:** Formular mit editierbarem Prompt-Entwurf und Pflichtfeldprüfung. Freitext wird nur im lokalen Widget gehalten, nie in einen MCP-Aufruf, Browser-Speicher oder einen Provider übertragen. Die Prüfung misst Vollständigkeit, keine inhaltliche Qualität.
- **Enterprise Scorer:** führt die bestehende, SHA256-gepinnte Capital-AI-Lernmethodik mit synthetischen Eingaben aus. Ein Gesamtwert erscheint nur bei allen Faktoren. Fehlende Werte werden nicht zu null. Keine Live-Kurse, Anlageempfehlung oder Ranking-Freigabe.
- **Oberfläche:** freigegebenes, SHA256-gepinntes CAI-ACT-Icon; HTML-Ressource mit eigenem SHA256 und geschlossener CSP. Der MCP Apps- und ChatGPT-Kompatibilitätsverweis zeigen auf dieselbe Ressource.

Lokal mit Node 24 (oder einer Node-Version mit `node:module.stripTypeScriptTypes`):

```sh
node --test packages/eif-product/cai-act-private-workbench.test.mjs
node packages/eif-product/cai-act-private-workbench.mjs --local-private-preview
```

Stdio-Host: initialisieren, `notifications/initialized`, Werkzeug `cai_act_open_private_workbench` ohne Argumente öffnen. Das ist **keine** Remote-Host-Anbindung. Vor einem ChatGPT-Wechsel müssen ein zugelassener authentifizierter Private-Host-Pfad sowie echte Einbettung und Navigation separat abgenommen werden. Keine neue Installation, kein Austausch des bestehenden MCP-Endpunkts oder Deployment aus diesem PR.
