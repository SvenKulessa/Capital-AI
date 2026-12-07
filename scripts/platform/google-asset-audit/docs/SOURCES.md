# Quellen und konkreter Projektbezug

Abrufdatum: 04.12.2026. Nur kurze eigene Zusammenfassungen; keine Kopie fremder Dokumentation. Aktuelle Angaben vor der tatsächlichen Einreichung erneut mit dem eigenen Google-Vorgang abgleichen.

| Primärquelle | Praktische Verwendung |
| --- | --- |
| https://support.google.com/cloud/answer/13804565?hl=en | Funktionsdemo muss die echte App, vollständigen Englisch-Consent und die Nutzung jedes beantragten Scopes zeigen; mehrere Consent-Flows getrennt abdecken |
| https://developers.google.com/workspace/drive/api/guides/api-specific-auth | drive.file ist auf appbezogene Dateien beschränkt; drive.readonly ist restricted; eine erforderliche Sicherheitsbewertung hängt vom tatsächlichen Datenfluss ab |
| https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification | Restricted-Scope-Verfahren und tatsächliche Ausnahmen/Assessment-Anforderungen prüfen; nicht allein aus CLI-Erfolg ableiten |
| https://developers.google.com/youtube/data/guides/quota_and_compliance_audits | YouTube-API-Compliance-/Quota-Audit von OAuth-Prüfung unterscheiden; aktuelle Anforderungen können von historischen Projektdokumenten abweichen |
| https://developers.google.com/youtube/data/reference/rest/v3/videos/insert | Tatsächlicher Upload und zulässige OAuth-Scopes; Sichtbarkeit immer ausdrücklich setzen, nie aus Defaults ableiten |
| https://docs.cloud.google.com/sdk/gcloud/reference/services/enable | Begrenzter API-Aktivierungsadapter |
| https://docs.cloud.google.com/sdk/gcloud/reference/projects/add-iam-policy-binding | Präzise Projekt-/Member-/Role-Bindung, keine generische Ownerrolle |
| https://cli.github.com/manual/gh_api | Bestehende CLI als Transport für konkrete GitHub-REST-Aufrufe |
| https://gumroad.com/help/article/66-gumroads-fees | Gebühren vor tatsächlicher Preisfreigabe aktuell kalkulieren; keine feste Marge behaupten |

Die Google-YouTube-Dokumentation wurde im November/Dezember 2026 aktualisiert. Historische Aussagen, öffentliche/unlisted Uploads erforderten generell ein API-Audit wegen automatischer Private-Beschränkung, werden von diesem Paket nicht als aktuelle pauschale Regel fortgeschrieben. Tatsächlicher Projektaudit, Quota, Nutzerzustimmung und API-Antwort bleiben jeweils getrennte Nachweise.

## Eigener Pilot: geprüfte Repository-Basis

`SvenKulessa/Capital-AI`, Main `66384b2ae30c8340d149cc934bddf61e7c34d997`; Root AGENTS.md und Skill-Registry gelesen. Relevante Quellen: `docs/growth/GOOGLE-OAUTH-SCOPE-RECONCILIATION-20261118.md`, `docs/growth/GOOGLE-OAUTH-VERIFICATION-20261114.md`, `docs/platform/GOOGLE-CLOUD-OPERATOR-OIDC.md`, `server/social-media/youtube-oauth-start.mjs`, `.github/workflows/google-cloud-admin.yml`, Issue #559. Die bestehende aktuelle Source fordert für den YouTube-Server genau readonly und upload; die Dokumentation führt den separaten Acode/Rclone-Desktop-Client mit drive.readonly im selben Projekt an. Eine Dokumentation beweist keinen tatsächlichen Live-Client.

Google Console war in dieser Sitzung nicht erreichbar. Lokales `gh` hatte keine Anmeldung; `gcloud` war nicht installiert. Damit wurden in dieser Sitzung keine Google-IAM-/OAuth-/Service-Mutationen mit dem Script ausgeführt und keine neue Google-Einreichung behauptet. Tests decken den Adapter mit synthetischen Antworten ab. Das bestehende Demo war per Metadaten lesbar, sein sichtbarer Inhalt wurde nicht vollständig abgenommen.
