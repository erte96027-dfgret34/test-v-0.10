import React from "react";
import { HolographicPanel } from "./HolographicPanel";
import { useConnectionStatus, useArbitrageStats } from "@/hooks/useArbitrageData";
import { Activity, TrendingUp, Clock } from "lucide-react";
import { cn } from "@/lib/utils";

export function HeaderPanel() {
  const { data: connectionStatus } = useConnectionStatus();
  const { data: stats } = useArbitrageStats();

  const isOnline = connectionStatus?.bingx && connectionStatus?.gate;

  return (
    <HolographicPanel className="m-4">
      <div className="flex flex-col lg:flex-row justify-between items-center gap-4">
        <div className="flex items-center space-x-4">
          <div className="text-3xl font-bold neon-glow">
            <TrendingUp className="inline mr-2" />
            АРБИТРАЖ СЕИТ
          </div>
          <div className="text-neon-orange text-xl font-semibold">
            ФЬЮЧЕРСЫ РЕАЛЬНОГО ВРЕМЕНИ
          </div>
        </div>
        
        <div className="flex items-center space-x-6">
          <div className="flex items-center space-x-2" data-testid="connection-status">
            <span className="text-sm">СТАТУС:</span>
            <div 
              className={cn(
                "w-3 h-3 rounded-full animate-pulse",
                isOnline ? "status-online" : "status-offline"
              )}
            />
            <span 
              className={cn(
                "font-semibold",
                isOnline ? "text-neon-green" : "text-neon-red"
              )}
            >
              {isOnline ? "ОНЛАЙН" : "ОФФЛАЙН"}
            </span>
          </div>
          
          <div className="text-sm" data-testid="last-update">
            ОБНОВЛЕНО: 
            <span className="text-neon-orange font-mono ml-1">
              {connectionStatus?.lastUpdate 
                ? new Date(connectionStatus.lastUpdate).toLocaleTimeString('ru-RU')
                : '--:--:--'
              }
            </span>
          </div>
          
          <div className="text-sm" data-testid="total-pairs">
            ПАРЫ: 
            <span className="text-neon-cyan font-bold ml-1">
              {stats?.activeOpportunities || 0}
            </span>
          </div>
        </div>
      </div>
    </HolographicPanel>
  );
}
