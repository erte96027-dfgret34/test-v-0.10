import React from "react";
import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import ArbitrageMonitor from "@/pages/ArbitrageMonitor";
import NotFound from "@/pages/not-found";

// Компонент для автообновления балансов в фоне
function BackgroundBalanceUpdater() {
  // Автообновление балансов каждые 5 секунд ВСЕГДА в фоне
  useQuery({
    queryKey: ['/api/balances/background'],
    queryFn: async () => {
      console.log('🔄 [Background] Автообновление балансов...');
      const response = await fetch('/api/balances/refresh', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        }
      });
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const data = await response.json();
      console.log('✅ [Background] Балансы обновлены:', new Date().toLocaleTimeString());
      return data;
    },
    enabled: true, // ВСЕГДА включено
    refetchInterval: 3000, // каждые 3 секунды для более частого обновления балансов
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: true,
  });

  return null; // невидимый компонент
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={ArbitrageMonitor} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <div className="dark">
          <BackgroundBalanceUpdater />
          <Toaster />
          <Router />
        </div>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
