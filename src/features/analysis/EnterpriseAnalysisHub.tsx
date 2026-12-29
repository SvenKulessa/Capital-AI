import { PortfolioBenchmarkDashboard } from './PortfolioBenchmarkDashboard';
import { AnalyticsHubArticle } from './AnalyticsHubArticle';
import { PublicDevelopmentMilestones } from './PublicDevelopmentMilestones';
import { HistoricalAnalyticsDemo } from './HistoricalAnalyticsDemo';
import { ProductDisclaimer } from '../../components/ProductDisclaimer';
import { HubNavigationPanel } from '../../components/HubNavigationPanel';
import { navigateAppLocation } from '../../utils/appNavigation';
import { ContactForm } from '../../components/ContactForm';
import { useHubTab } from '../../hooks/useHubTab';
import { AnalysisComponentExplorer } from './AnalysisComponentExplorer';
import {
  SentimentIntelligencePanel,
} from './MarketIntelligencePanels';
import { analysisUiEnabled } from './analysisUiFlags';
const TABS = [
  'overview',
  'components',
  'sentiment',
  'kontakt',
] as const;
export function EnterpriseAnalysisHub({
}: {
  onSelectAsset?: (symbol: string) => void;
}) {
  const [tab] = useHubTab(TABS, 'overview');
  const enabledTabs = TABS.filter(
    (id) =>
      !['components', 'sentiment'].includes(id) ||
      analysisUiEnabled(id as 'components' | 'sentiment'),
  );
  const active = enabledTabs.includes(tab) ? tab : 'overview';
  return (
    <div className="space-y-6">
      <HubNavigationPanel hubId="marketscreener" onNavigate={navigateAppLocation} />
      {active === 'overview' && <AnalyticsHubArticle />}
      {active === 'overview' && <PublicDevelopmentMilestones />}
      {active === 'overview' && <PortfolioBenchmarkDashboard />}
      {active === 'overview' && <HistoricalAnalyticsDemo showMethodology={false} />}
      {active === 'components' && <AnalysisComponentExplorer />}
      {active === 'sentiment' && <SentimentIntelligencePanel />}
      {active === 'kontakt' && <ContactForm />}
    </div>
  );
}
