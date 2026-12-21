# SEC EDGAR · 0-EUR Fundamentals Pilot

Status: local, read-only, no public endpoint or scheduling. Tested on CAPITAL-AI
main 96c47013f9f1d57299529a059bd422a2e8881a8b.

    node --test server/sec-edgar-fundamentals.test.mjs
    SEC_EDGAR_CONTACT=<actual service email> node scripts/sec-edgar-fundamentals.mjs 320193 2026-12-21

Use an actual operator email in the User-Agent and respect SEC's Fair Access
policy. The per-reader local one-request-per-second budget is not a shared quota:
coordinate rate limits and add a cache before connecting a customer route. The
read-only source is https://www.sec.gov/search-filings/edgar-application-programming-interfaces .
No secret, add-on, subscription, preview key, or market-data vendor is required.

The pilot supports annual 10-K/10-K-A US GAAP and USD facts only. As-of date is
inclusive in UTC day granularity. Output is keyed by CIK and links concept,
period, filed date and accessions to each original filing. Missing, stale or
ambiguous facts are not replaced with zeros. Derived FCF is operating cash flow
less reported PP&E purchases from the same filing and same period. No price,
ROIC, forecast, complete valuation or investment recommendation is implied.

Next slice: fixed allowlist of CIKs; cache/revalidation respecting SEC fair
access; integration with the existing analysis data-authority/evidence contract
and access control; public source/date display. Full value check stays BLOCKED
until separately licensed price data and all calculation inputs are available.
