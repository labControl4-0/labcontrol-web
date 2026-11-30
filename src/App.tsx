import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import AuthLayout from "@/components/auth/AuthLayout";
import RedirectIfAuthenticated from "@/components/auth/RedirectIfAuthenticated";
import RequireAuth from "@/components/auth/RequireAuth";
import Login from "./pages/Login.tsx";
import Register from "./pages/Register.tsx";
import NotFound from "./pages/NotFound.tsx";
import PlantsPage from "./pages/PlantsPage.tsx";
import BlueprintPage from "./pages/BlueprintPage.tsx";

// Charts are heavy: the dashboard code downloads only when the route opens
const Dashboard = lazy(() => import("./pages/Dashboard.tsx"));
const Alerts = lazy(() => import("./pages/Alerts.tsx"));
const MachineDetail = lazy(() => import("./pages/MachineDetail.tsx"));

const pageFallback = <div className="min-h-screen bg-[#0B0F19]" aria-busy="true" aria-label="Loading page" />;

// Data younger than 30 s is reused when another screen asks for it (plants, machines, summary),
// so moving between dashboard, alerts and machine pages does not download the same lists again.
// Each screen still sets its own refresh interval, and polling stops when the screen closes.
const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } });

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
      <TooltipProvider>
        <Toaster richColors position="bottom-right" theme="dark" />
        <BrowserRouter>
          <Routes>
            <Route element={<RedirectIfAuthenticated />}>
              <Route element={<AuthLayout />}>
                <Route path="/" element={<Login />} />
                <Route path="/register" element={<Register />} />
              </Route>
            </Route>
            <Route element={<RequireAuth />}>
              <Route path="/plants" element={<PlantsPage />} />
              <Route path="/plants/:plantId/blueprint" element={<BlueprintPage />} />
              <Route
                path="/dashboard"
                element={
                  <Suspense fallback={<div className="min-h-screen bg-[#0B0F19]" aria-busy="true" aria-label="Loading dashboard" />}>
                    <Dashboard />
                  </Suspense>
                }
              />
              <Route path="/alerts" element={<Suspense fallback={pageFallback}><Alerts /></Suspense>} />
              <Route
                path="/plants/:plantId/machines/:machineId"
                element={<Suspense fallback={pageFallback}><MachineDetail /></Suspense>}
              />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
