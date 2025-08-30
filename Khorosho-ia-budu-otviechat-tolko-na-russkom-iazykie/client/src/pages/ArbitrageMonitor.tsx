import React, { useState } from "react";
import { HeaderPanel } from "@/components/HeaderPanel";
import { StatsPanel } from "@/components/StatsPanel";
import { ArbitrageTable } from "@/components/ArbitrageTable";
import { FooterPanel } from "@/components/FooterPanel";
import { useWebSocket } from "@/hooks/useWebSocket";
import type { FilterOptions } from "@/types/arbitrage";

export default function ArbitrageMonitor() {
  const [filters, setFilters] = useState<FilterOptions>({});
  
  // WebSocket connection for real-time updates
  const { isConnected, connectionStatus } = useWebSocket({ enabled: true });

  const handleFilterByMinArbitrage = () => {
    setFilters(prev => ({ ...prev, minArbitrage: 1, onlyProfit: true }));
  };

  const handleFilterByVolume = () => {
    setFilters(prev => ({ ...prev, minVolume: 1000000 })); // 1M minimum volume
  };

  const handleFilterByBTC = () => {
    setFilters(prev => ({ ...prev, btcPairs: true }));
  };

  const handleClearFilters = () => {
    setFilters({});
  };

  return (
    <div className="min-h-screen bg-cyber-dark">
      <HeaderPanel />
      
      {/* WebSocket status indicator */}
      <div className="mx-4 mb-2">
        <div className={`text-xs flex items-center gap-2 ${
          isConnected 
            ? 'text-neon-green' 
            : connectionStatus === 'connecting' 
              ? 'text-neon-orange animate-pulse' 
              : 'text-neon-red'
        }`}>
          <div className={`w-2 h-2 rounded-full ${
            isConnected 
              ? 'bg-neon-green animate-pulse' 
              : 'bg-neon-red'
          }`} />
          WebSocket: {isConnected ? 'Подключен' : connectionStatus === 'connecting' ? 'Подключение...' : 'Отключен'}
          {isConnected && ' - Обновления в реальном времени'}
        </div>
      </div>
      
      <div className="mx-4 grid grid-cols-1 xl:grid-cols-4 gap-4">
        <div className="xl:col-span-1">
          <StatsPanel
            onFilterByMinArbitrage={handleFilterByMinArbitrage}
            onFilterByVolume={handleFilterByVolume}
            onFilterByBTC={handleFilterByBTC}
            onClearFilters={handleClearFilters}
          />
        </div>
        
        <div className="xl:col-span-3">
          <ArbitrageTable
            filters={filters}
            onFiltersChange={setFilters}
          />
        </div>
      </div>
      
      <FooterPanel />
    </div>
  );
}
