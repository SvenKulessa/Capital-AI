/**
 * CAPITAL AI — PROVIDER REGISTRY & CAPABILITY CONTRACTS TEST SUITE (WP-004)
 * Validates ProviderContract, ProviderCapabilityContract, AP-003 Routing, AP-006 Budget Cap (< 40 EUR)
 */

import {
  PROVIDER_REGISTRY,
  ProviderContractSchema,
  ProviderRegistryService,
} from '../../config/providers/providerRegistry';

export function runProviderRegistryValidationSuite(): { passed: boolean; results: string[] } {
  const results: string[] = [];
  let allPassed = true;

  // Test 1: Verify all registered providers adhere to ProviderContractSchema
  const providerIds = Object.keys(PROVIDER_REGISTRY);
  results.push(`[TEST 1] Auditing ${providerIds.length} registered providers against ProviderContractSchema...`);

  for (const id of providerIds) {
    const provider = PROVIDER_REGISTRY[id];
    const parseResult = ProviderContractSchema.safeParse(provider);
    if (parseResult.success) {
      results.push(`  ✓ Provider "${provider.name}" (${provider.slug}) conforms strictly to ProviderContractSchema.`);
    } else {
      allPassed = false;
      results.push(`  ✗ Provider "${id}" schema validation failed: ${JSON.stringify(parseResult.error.format())}`);
    }
  }

  // Test 2: PRODUCT selection/blueprint eligibility is independent from Production Admission.
  results.push('[TEST 2] Verifying selectable/blueprint providers remain visible while BLOCKED...');
  const selectableProviders = ProviderRegistryService.getSelectableProviders();
  const blueprintProviders = ProviderRegistryService.getBlueprintEligibleProviders();
  const blockedProviders = ProviderRegistryService.getAllProviders().filter(
    provider => provider.productionAdmission === 'BLOCKED'
  );
  const selectionInvariantHolds =
    blockedProviders.length > 0 &&
    blockedProviders.every(provider =>
      ProviderRegistryService.isProviderSelectable(provider.id) &&
      ProviderRegistryService.isProviderBlueprintEligible(provider.id)
    ) &&
    selectableProviders.length === ProviderRegistryService.getAllProviders().length &&
    blueprintProviders.length === ProviderRegistryService.getAllProviders().length;

  if (selectionInvariantHolds) {
    results.push('  ✓ BLOCKED providers remain selectable and blueprint-eligible.');
  } else {
    allPassed = false;
    results.push('  ✗ productionAdmission incorrectly removed a provider from selection/blueprint scope.');
  }

  // Test 3: Open-Source/Open-Data admission still blocks runtime routing (AP-003).
  results.push('[TEST 3] Verifying fail-closed Open-Source/Open-Data production routing...');
  const cryptoProviders = ProviderRegistryService.getProductionAdmittedHealthyProvidersForAsset('crypto');
  const macroProviders = ProviderRegistryService.getProductionAdmittedHealthyProvidersForAsset('fixed_income');
  if (cryptoProviders.length === 0 && macroProviders.length === 0) {
    results.push('  ✓ Non-admitted provider metadata is not production-routable without OPEN_SOURCE_OPEN_DATA_ADMITTED.');
  } else {
    allPassed = false;
    results.push('  ✗ Non-admitted provider became production-routable.');
  }

  // Test 4: Budget Constraint & Monthly Operating Cap <= 40 EUR (AP-006)
  results.push('[TEST 3] Verifying Monthly Provider Operating Budget <= 40.00 EUR (AP-006)...');
  const budgetAudit = ProviderRegistryService.calculateTotalProviderSpendEur();
  if (budgetAudit.isWithinBudget && budgetAudit.totalMonthlySpendEur <= 40.0) {
    results.push(
      `  ✓ Provider budget compliant: ${budgetAudit.totalMonthlySpendEur.toFixed(2)} € / ${budgetAudit.budgetCapEur.toFixed(2)} € (Buffer: ${budgetAudit.remainingBudgetEur.toFixed(2)} €).`
    );
  } else {
    allPassed = false;
    results.push(
      `  ✗ Provider budget breach! Total: ${budgetAudit.totalMonthlySpendEur} € exceeds cap of ${budgetAudit.budgetCapEur} €`
    );
  }

  // Test 5: Comprehensive Audit Report Generation
  results.push('[TEST 5] Verifying Provider Audit & Alerting generation...');
  const auditReport = ProviderRegistryService.auditProviderHealthAndBudget();
  if (providerIds.length > 0 && auditReport.totalProvidersCount === providerIds.length &&
      auditReport.admittedProvidersCount === 0 &&
      auditReport.blockedProvidersCount === auditReport.totalProvidersCount &&
      auditReport.healthyCount === 0 && auditReport.averageLatencyMs === null) {
    results.push('  ✓ Audit report exposes no synthetic health/latency evidence for blocked providers.');
  } else {
    allPassed = false;
    results.push('  ✗ Audit report exposed blocked provider telemetry as productive evidence.');
  }

  return { passed: allPassed, results };
}
