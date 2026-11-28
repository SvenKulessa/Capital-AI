import { ANALYSIS_DOCUMENTATION } from '../../../shared/analysis-documentation.mjs';
const BlueprintOfferPage = lazy(() => import('../../features/pricing/BlueprintOfferPage').then(module => ({ default: module.BlueprintOfferPage })));
const GovernanceEvidenceSprintPage = lazy(() => import('../../features/home/GovernanceEvidenceSprintPage').then(module => ({ default: module.GovernanceEvidenceSprintPage })));
const CheckoutConfirmationPage = lazy(() => import('../../features/pricing/CheckoutConfirmationPage').then(module => ({ default: module.CheckoutConfirmationPage })));
import { BrandLogo } from '../../components/BrandLogo';
const AccountRightsPage = lazy(() => import('../../features/account/AccountRightsPage').then(module => ({default:module.AccountRightsPage})));
import { lazy } from 'react';
import type { LegalRoute } from '../../components/LegalAndFaqPages';
import { LICENSE_ROUTES, type LicenseRoute } from '../../data/providerLicenseReview';
import { MARKET_ASSETS } from '../../data/mockData';
import type {
  AssetSubclass,
  MainCategory,
  MarketAsset,
} from '../../entities/market/model';
import type { CoreModule } from '../../entities/module/model';
import { HomePage } from '../../features/home/HomePage';
import { DataUnavailable } from '../../shared/ui/DataUnavailable';
import { LEGAL_ROUTES } from './routes';

const SubscriptionPage = lazy(() => import('../../features/account/SubscriptionPage').then(module => ({default:module.SubscriptionPage})));

const PrivateDashboardPage = lazy(() => import('../../features/account/PrivateDashboardPage').then(module => ({default:module.PrivateDashboardPage})));

const BlogPage = lazy(() => import('../../features/learning/BlogPage').then(module => ({ default: module.BlogPage })));
const AgentRacePage = lazy(() => import('../../features/agent-race/AgentRacePage').then(module => ({ default: module.AgentRacePage })));
const SocialHubPage = lazy(() => import('../../features/social/SocialHubPage').then(module => ({ default: module.SocialHubPage })));

const LoginPage = lazy(() =>
  import('../../features/auth/LoginPage').then((module) => ({
    default: module.LoginPage,
  })),
);
const LegalAndFaqPages = lazy(() =>
  import('../../components/LegalAndFaqPages').then((module) => ({
    default: module.LegalAndFaqPages,
  })),
);
const LicenseInformationPages = lazy(() =>
  import('../../components/LicenseInformationPages').then((module) => ({
    default: module.LicenseInformationPages,
  })),
);

const ProfilePage = lazy(() =>
  import('../../components/ProfilePage').then((module) => ({
    default: module.ProfilePage,
  })),
);
const SecurityPage = lazy(() =>
  import('../../components/SecurityPage').then((module) => ({
    default: module.SecurityPage,
  })),
);
const KeyVaultPage = lazy(() =>
  import('../../components/KeyVaultPage').then((module) => ({
    default: module.KeyVaultPage,
  })),
);
const RenderOwnerDashboardPage = lazy(() =>
  import('../../components/RenderOwnerDashboardPage').then((module) => ({
    default: module.RenderOwnerDashboardPage,
  })),
);
const PersonalWorkspacePage = lazy(() =>
  import('../../components/PersonalWorkspacePage').then((module) => ({
    default: module.PersonalWorkspacePage,
  })),
);
const AnalysisComponentsPage = lazy(() =>
  import('../../features/documentation/AnalysisComponentsPage').then(module => ({ default: module.AnalysisComponentsPage })),
);
const ArchitecturePage = lazy(() =>
  import('../../components/ArchitecturePage').then((module) => ({
    default: module.ArchitecturePage,
  })),
);
const TokenomicsPage = lazy(() =>
  import('../../components/TokenomicsPage').then((module) => ({
    default: module.TokenomicsPage,
  })),
);
const PipelineBuilder = lazy(() =>
  import('../../features/pipeline-builder/PipelineBuilder').then((module) => ({
    default: module.PipelineBuilder,
  })),
);
const FounderRelationsPage = lazy(() => import('../../features/studio/FounderRelationsPage').then(module => ({ default: module.FounderRelationsPage })));
const StudioPage = lazy(() =>
  import('../../features/studio/StudioPage').then((module) => ({
    default: module.StudioPage,
  })),
);
const LearningPortalPage = lazy(() =>
  import('../../features/learning/LearningPortalPage').then((module) => ({
    default: module.LearningPortalPage,
  })),
);
const ControlCenterPage = lazy(() =>
  import('../../components/ControlCenterPage').then((module) => ({
    default: module.ControlCenterPage,
  })),
);
const BlueprintDocumentationPage = lazy(() =>
  import('../../features/documentation/BlueprintDocumentationPage').then((module) => ({
    default: module.BlueprintDocumentationPage,
  })),
);
const DocumentationHub = lazy(() =>
  import('../../features/documentation/DocumentationHub').then((module) => ({
    default: module.DocumentationHub,
  })),
);
const EnterpriseAnalysisHub = lazy(() =>
  import('../../features/analysis/EnterpriseAnalysisHub').then((module) => ({ default: module.EnterpriseAnalysisHub })),
);

type AppRoutesProps = {
  currentRoute: string;
  navigateTo: (path: string) => void;
  onSelectAsset: (asset: MarketAsset) => void;
  onOpenMarketscreener: () => void;
  onOpenAnalysis: () => void;
  onOpenSectorAnalysis: () => void;
  onOpenModule: (moduleId: string) => void;
  onOpenVocabulary: () => void;
  onOpenPriceAlerts: () => void;
  onOpenMonetization: () => void;
  onOpenWhaleRadar: () => void;
  onSelectSubclass: (subclass: AssetSubclass, category: MainCategory) => void;
  onExploreMarkets: (category?: MainCategory | 'ALLE') => void;
  onSelectModule: (module: CoreModule) => void;
  onStartProductTour: () => void;
};

export function AppRoutes({
  currentRoute,
  navigateTo,
  onSelectAsset,
  onOpenMarketscreener,
  onOpenAnalysis,
  onOpenSectorAnalysis,
  onOpenModule,
  onOpenVocabulary,
  onOpenPriceAlerts,
  onOpenMonetization,
  onOpenWhaleRadar,
  onSelectSubclass,
  onExploreMarkets,
  onSelectModule,
  onStartProductTour,
}: AppRoutesProps) {
  if (currentRoute === '/agent-race' || currentRoute === '/agent-races') return <AgentRacePage />;
  if (currentRoute === '/social') return <SocialHubPage onNavigate={navigateTo} />;
  if (currentRoute === '/blog' || currentRoute.startsWith('/blog/')) return <BlogPage path={currentRoute} />;

  if (currentRoute === '/login') {
    return (
      <LoginPage
        onBackToHome={() => navigateTo('/')}
        onNavigateFaq={() => navigateTo('/faq')}
        onNavigateLegal={navigateTo}
      />
    );
  }

  if (currentRoute === '/profile/rights') return <AccountRightsPage onNavigate={navigateTo} />;
  if (currentRoute === '/profile/subscription') return <SubscriptionPage onNavigate={navigateTo} />;
  if (currentRoute === '/profile/dashboard') return <PrivateDashboardPage onNavigate={navigateTo} />;

  if (currentRoute === '/profile') {
    return <ProfilePage onNavigate={navigateTo} />;
  }

  if (currentRoute === '/profile/security') {
    return <SecurityPage onNavigate={navigateTo} />;
  }

  if (currentRoute === '/profile/key-vault') {
    return <KeyVaultPage onNavigate={navigateTo} />;
  }
  if (currentRoute === '/profile/workspace') {
    return <ProfilePage onNavigate={navigateTo} />;
  }
  if (currentRoute === '/profile/render-dashboard') {
    return <RenderOwnerDashboardPage onNavigate={navigateTo} />;
  }

  if (currentRoute === '/pipeline-builder') {
    return (
      <PipelineBuilder
        onBackToHome={() => navigateTo('/')}
        onNavigateLogin={() => navigateTo('/login')}
        onNavigateTokenomics={() => navigateTo('/tokenomics')}
      />
    );
  }

  if (currentRoute === '/founder') return <FounderRelationsPage />;
  if (currentRoute === '/studio') {
    return (
      <StudioPage
        onBackToHome={() => navigateTo('/')}
        onNavigateLogin={() => navigateTo('/login')}
        onNavigateLegal={navigateTo}
        onNavigate={navigateTo}
      />
    );
  }

  if (currentRoute === ANALYSIS_DOCUMENTATION) return <AnalysisComponentsPage />;

  if (currentRoute === '/architecture') {
    return (
      <ArchitecturePage
        onBackToHome={() => navigateTo('/')}
        onNavigateLogin={() => navigateTo('/login')}
        onNavigateLegal={navigateTo}
        onNavigateTokenomics={() => navigateTo('/tokenomics')}
      />
    );
  }

  if (currentRoute === '/tokenomics') {
    return (
      <TokenomicsPage
        onBackToHome={() => navigateTo('/')}
        onNavigateLogin={() => navigateTo('/login')}
        onNavigateLegal={navigateTo}
      />
    );
  }

  if (currentRoute === '/provider-status') {
    return (
      <DataUnavailable
        title="Provider-Status"
        required="freigegebene öffentliche Runtime-, Provider- und Health-Evidence"
      />
    );
  }

  if (currentRoute === '/marketscreener/dokumentation') {
    return <BlueprintDocumentationPage onNavigate={navigateTo} />;
  }

  if (currentRoute === '/dokumentation') {
    return (
      <DocumentationHub
        onBackToHome={() => navigateTo('/')}
        onNavigate={navigateTo}
      />
    );
  }

  if (currentRoute === '/screener' || currentRoute === '/marketscreener') {
    return (
      <div className="hub-universe hub-universe--marketscreener w-full text-slate-100 min-h-screen py-6 px-3 sm:px-6 space-y-6">
        <div className="flex flex-col gap-3 border-b border-slate-800 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
            <BrandLogo variant="vendor" size="sm" onClick={() => navigateTo('/')} />
            <span>/</span>
            <span className="hub-heading font-bold">
              Analytics Hub
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigateTo('/marketscreener/dokumentation')}
              data-hub="documentation" className="hub-tab !text-xs"
            >
              Dokumentation
            </button>
            <button
              type="button"
              onClick={() => navigateTo('/')}
              className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white text-xs font-bold transition-all cursor-pointer"
            >
              ← Zurück zur Startseite
            </button>
          </div>
        </div>
        <EnterpriseAnalysisHub
          onSelectAsset={(symbol) => {
            const found = MARKET_ASSETS.find((asset) => asset.symbol === symbol);
            if (found) onSelectAsset(found);
          }}
        />

      </div>
    );
  }

  if (currentRoute === '/governance-evidence-sprint') return <GovernanceEvidenceSprintPage />;
  if (currentRoute === '/blueprints') return <BlueprintOfferPage />;
  if (currentRoute === '/checkout/confirmation') return <CheckoutConfirmationPage />;

  if (
    currentRoute === '/learning' ||
    currentRoute === '/vocabulary' ||
    currentRoute.startsWith('/vocabulary/')
  ) {
    const vocabularyTermId = currentRoute.startsWith('/vocabulary/')
      ? currentRoute.slice('/vocabulary/'.length)
      : undefined;

    return (
      <LearningPortalPage
        onBackToHome={() => navigateTo('/')}
        onNavigateLogin={() => navigateTo('/login')}
        onNavigateTab={navigateTo}
        initialVocabularyTermId={vocabularyTermId}
      />
    );
  }

  if (currentRoute === '/control-center' || currentRoute.startsWith('/control-center/')) {
    return (
      <ControlCenterPage
        onBackToHome={() => navigateTo('/')}
        onNavigateLogin={() => navigateTo('/login')}
        onNavigateTab={navigateTo}
      />
    );
  }

  if (LICENSE_ROUTES.includes(currentRoute as LicenseRoute)) {
    return (
      <LicenseInformationPages
        route={currentRoute as LicenseRoute}
        onNavigate={navigateTo}
      />
    );
  }

  if (LEGAL_ROUTES.includes(currentRoute as LegalRoute)) {
    return (
      <LegalAndFaqPages
        route={currentRoute as LegalRoute}
        onNavigate={navigateTo}
      />
    );
  }

  return (
    <HomePage
      currentRoute={currentRoute}
      onNavigate={navigateTo}
      onOpenMarketscreener={onOpenMarketscreener}
      onOpenAnalysis={onOpenAnalysis}
      onOpenSectorAnalysis={onOpenSectorAnalysis}
      onOpenModule={onOpenModule}
      onOpenVocabulary={onOpenVocabulary}
      onOpenPriceAlerts={onOpenPriceAlerts}
      onOpenMonetization={onOpenMonetization}
      onOpenWhaleRadar={onOpenWhaleRadar}
      onNavigateLogin={() => navigateTo('/login')}
      onSelectSubclass={onSelectSubclass}
      onExploreMarkets={onExploreMarkets}
      onSelectAsset={onSelectAsset}
      onSelectModule={onSelectModule}
      onStartProductTour={onStartProductTour}
    />
  );
}
