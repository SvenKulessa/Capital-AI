# Verantwortlichkeiten
Domain Owner: MARKET
Escalation Owner: CAPITAL-AI-MARKET
Governance Owner: CAPITAL-AI-TRUST
## Domain Ownership
MARKET verantwortet die fachliche Projektion; TRUST prüft Datenisolation.
## Security Constraints
Security Boundary: serverseitig authentifizierte Reader, kein öffentlicher Endpoint.
Threat Assumptions: manipulierte KPI-Daten, fremde Mandanten, falsche Attribution.
## Failure Conditions
Failure Behaviour: generischer Fehler, keine Rohdaten im Fehlertext.
Fail Closed Policy: fehlende Autorität oder inkonsistente Identität sperrt den Report.
## Escalation Matrix
MARKET für Metriken, TRUST für Datenschutz, GROWTH für Maßnahmen.
