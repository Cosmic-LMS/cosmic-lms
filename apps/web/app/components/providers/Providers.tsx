'use client';

import { CloudProviders } from '@cloud/web/providers';
import { AuthProvider } from '@/app/contexts/AuthContext';
import { FeatureFlagsProvider } from '@/app/contexts/FeatureFlagsContext';
import { SchoolSettingsProvider } from '@/app/contexts/SchoolSettingsContext';
import { ToastProvider } from '@/app/contexts/ToastContext';
import { TitleManager } from '@/app/components/TitleManager';
import { DemoGate } from '@/app/demo/DemoGate';
import { DemoBanner } from '@/app/demo/DemoBanner';
import type { DemoRole } from '@/app/demo/config';
import type { BrandingSettings } from '@/app/api/settings';

interface ProvidersProps {
  children: React.ReactNode;
  initialBranding?: BrandingSettings;
  /** Set only while a guest is touring the demo; null in every real session. */
  demoRole?: DemoRole | null;
}

// Static import keeps the tree shape stable; a dynamic swap remounted the whole app (BSCH-127).
export function Providers({ children, initialBranding, demoRole = null }: ProvidersProps) {
  return (
    <CloudProviders>
      {/* Installs the demo's fixture server before the auth context looks for a
          real session. Renders nothing unless the demo cookie is set. */}
      <DemoGate role={demoRole} />
      <AuthProvider>
        <FeatureFlagsProvider>
          <SchoolSettingsProvider initialBranding={initialBranding}>
            <ToastProvider>
              <TitleManager />
              <DemoBanner role={demoRole} />
              {children}
            </ToastProvider>
          </SchoolSettingsProvider>
        </FeatureFlagsProvider>
      </AuthProvider>
    </CloudProviders>
  );
}
