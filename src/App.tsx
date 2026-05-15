import '@/lib/sentry';
import { lazy, Suspense } from 'react';
import { HashRouter, Routes, Route } from 'react-router-dom';
import { ActionsProvider } from '@/context/ActionsContext';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ErrorBusProvider } from '@/components/ErrorBus';
import { Layout } from '@/components/Layout';
import DashboardOverview from '@/pages/DashboardOverview';
import { WorkflowPlaceholders } from '@/components/WorkflowPlaceholders';
import AdminPage from '@/pages/AdminPage';
import KundenPage from '@/pages/KundenPage';
import MitarbeiterPage from '@/pages/MitarbeiterPage';
import MaterialPage from '@/pages/MaterialPage';
import AuftraegePage from '@/pages/AuftraegePage';
import PublicFormKunden from '@/pages/public/PublicForm_Kunden';
import PublicFormMitarbeiter from '@/pages/public/PublicForm_Mitarbeiter';
import PublicFormMaterial from '@/pages/public/PublicForm_Material';
import PublicFormAuftraege from '@/pages/public/PublicForm_Auftraege';
// <public:imports>
// </public:imports>
// <custom:imports>
// </custom:imports>

export default function App() {
  return (
    <ErrorBoundary>
      <ErrorBusProvider>
        <HashRouter>
          <ActionsProvider>
            <Routes>
              <Route path="public/6a06cdf9cb4a5d54d1430802" element={<PublicFormKunden />} />
              <Route path="public/6a06ce00aaef6f28e024b880" element={<PublicFormMitarbeiter />} />
              <Route path="public/6a06ce00f2e82194690d6934" element={<PublicFormMaterial />} />
              <Route path="public/6a06ce0131cbd4d17c36e7e1" element={<PublicFormAuftraege />} />
              {/* <public:routes> */}
              {/* </public:routes> */}
              <Route element={<Layout />}>
                <Route index element={<><div className="mb-8"><WorkflowPlaceholders /></div><DashboardOverview /></>} />
                <Route path="kunden" element={<KundenPage />} />
                <Route path="mitarbeiter" element={<MitarbeiterPage />} />
                <Route path="material" element={<MaterialPage />} />
                <Route path="auftraege" element={<AuftraegePage />} />
                <Route path="admin" element={<AdminPage />} />
                {/* <custom:routes> */}
                {/* </custom:routes> */}
              </Route>
            </Routes>
          </ActionsProvider>
        </HashRouter>
      </ErrorBusProvider>
    </ErrorBoundary>
  );
}
