import React, { useState } from "react";
import { HolographicPanel } from "./HolographicPanel";
import { useArbitrageStats } from "@/hooks/useArbitrageData";
import { Activity, BarChart3, Zap, History, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ApiKeyModal } from "./ApiKeyModal";
import { BalanceModal } from "./BalanceModal";
import { TradeHistoryModal } from "./TradeHistoryModal";
import AnimatedNumber from "./AnimatedNumber";
import { useQuery } from "@tanstack/react-query";

// Типы балансов (копируем из BalanceModal.tsx)
interface Balance {
  id: string;
  exchange: string;
  symbol: string;
  free: string;
  locked: string;
  total: string;
  usdtValue: string;
  lastUpdated: string;
}

interface BalanceResponse {
  exchangeBalances: Balance[];
  totalUSDT: string;
  lastUpdated: string;
  stats: {
    totalExchanges: number;
    successfulExchanges: number;
    totalBalances: number;
    errorCount: number;
  };
  errors?: string[];
  message?: string;
}

interface StatsPanelProps {
  onFilterByMinArbitrage: () => void;
  onFilterByVolume: () => void;
  onFilterByBTC: () => void;
  onClearFilters: () => void;
}

export function StatsPanel({
  onFilterByMinArbitrage,
  onFilterByVolume,
  onFilterByBTC,
  onClearFilters,
}: StatsPanelProps) {
  const { data: stats, isLoading } = useArbitrageStats();
  const [isBalanceModalOpen, setIsBalanceModalOpen] = useState(false);
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState(false);
  const [isTradeHistoryModalOpen, setIsTradeHistoryModalOpen] = useState(false);

  // Логирование убрано для улучшения производительности

  // Получение балансов для отображения на кнопке (обновляется автоматически фоновым процессом)
  const { data: balanceData } = useQuery<BalanceResponse>({
    queryKey: ['/api/balances'],
    refetchInterval: 10000, // Реже обновляем баланс на кнопке - каждые 10 секунд
    staleTime: 5000, // Кэш на 5 секунд
    gcTime: 30000, // Храним в памяти 30 секунд
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: true,
  });

  // Форматирование баланса для отображения
  const formatUSDT = (value: string) => {
    const num = parseFloat(value);
    if (num === 0) return "0";
    if (num < 1000) return num.toFixed(0);
    if (num < 1000000) return (num / 1000).toFixed(1) + "K";
    return (num / 1000000).toFixed(1) + "M";
  };

  const totalBalance = balanceData?.totalUSDT || "0";
  const formattedBalance = formatUSDT(totalBalance);

  if (isLoading) {
    return (
      <HolographicPanel>
        <div className="animate-pulse space-y-4">
          <div className="h-6 bg-cyber-gray rounded"></div>
          <div className="h-32 bg-cyber-gray rounded"></div>
        </div>
      </HolographicPanel>
    );
  }

  return (
    <HolographicPanel>
      <h3 className="text-xl font-bold mb-4 neon-glow">
        <Activity className="inline mr-2" />
        СТАТИСТИКА
      </h3>
      
      <div className="space-y-4">
        {stats?.maxArbitrage.percentage && stats.maxArbitrage.percentage > 0 && (
          <div 
            className="border border-neon-orange rounded p-3 animate-pulse-glow"
            data-testid="max-arbitrage-display"
          >
            <div className="text-sm text-neon-orange">МАКСИМАЛЬНЫЙ АРБИТРАЖ</div>
            <div className="text-lg font-bold profit-glow">
              {stats.maxArbitrage.symbol}
            </div>
            <div className="text-2xl font-bold profit-glow">
              +<AnimatedNumber
                value={stats.maxArbitrage.percentage}
                format={(val) => `${val.toFixed(2)}%`}
                className="profit-glow"
              />
            </div>
            <div className="text-xs text-cyber-light">
              BingX: <span>$<AnimatedNumber
                value={stats.maxArbitrage.bingxPrice || 0}
                format={(val) => val.toLocaleString()}
                className="text-cyber-light"
              /></span><br/>
              Gate.io: <span>$<AnimatedNumber
                value={stats.maxArbitrage.gatePrice || 0}
                format={(val) => val.toLocaleString()}
                className="text-cyber-light"
              /></span>
            </div>
          </div>
        )}
        
        <div className="space-y-3">
          <div className="flex justify-between" data-testid="active-opportunities">
            <span>Активные возможности:</span>
            <span className="text-neon-green font-bold">
              <AnimatedNumber
                value={stats?.activeOpportunities || 0}
                className="text-neon-green font-bold"
              />
            </span>
          </div>
          <div className="flex justify-between" data-testid="avg-difference">
            <span>Средняя разница:</span>
            <span className="text-neon-cyan font-bold">
              <AnimatedNumber
                value={stats?.avgDifference || 0}
                format={(val) => `${val.toFixed(2)}%`}
                className="text-neon-cyan font-bold"
              />
            </span>
          </div>
          <div className="flex justify-between" data-testid="volume-24h">
            <span>Объём за 24ч:</span>
            <span className="text-neon-orange font-bold">
              <AnimatedNumber
                value={stats?.volume24h || '$0'}
                className="text-neon-orange font-bold"
              />
            </span>
          </div>
          <div className="flex justify-between" data-testid="api-requests">
            <span>API запросов/сек:</span>
            <span className="text-neon-cyan font-bold animate-data-flow">
              <AnimatedNumber
                value={stats?.apiRequestsPerSec || 0}
                format={(val) => val.toFixed(1)}
                className="text-neon-cyan font-bold animate-data-flow"
              />
            </span>
          </div>
        </div>
      </div>
      
      <div className="mt-6">
        <h4 className="text-lg font-semibold mb-3 neon-glow">
          <BarChart3 className="inline mr-2 w-5 h-5" />
          БЫСТРЫЕ ФИЛЬТРЫ
        </h4>
        <div className="grid grid-cols-1 gap-2">
          <Button 
            className="cyber-button px-3 py-2 text-sm justify-start"
            onClick={onFilterByMinArbitrage}
            data-testid="button-filter-min-arbitrage"
          >
            <Zap className="w-4 h-4 mr-2" />
            Арбитраж {'>'} 1%
          </Button>
          <Button 
            className="cyber-button px-3 py-2 text-sm justify-start"
            onClick={() => {
              console.log('🎯🎯🎯 [StatsPanel] КНОПКА ИСТОРИЯ НАЖАТА!');
              console.log('🎯 [StatsPanel] Устанавливаем isTradeHistoryModalOpen = true');
              setIsTradeHistoryModalOpen(true);
              console.log('🎯 [StatsPanel] isTradeHistoryModalOpen установлено!');
            }}
            data-testid="button-trade-history"
          >
            <History className="w-4 h-4 mr-2" />
            История
          </Button>
          <Button 
            className="cyber-button px-3 py-2 text-sm justify-start"
            onClick={() => setIsBalanceModalOpen(true)}
            data-testid="button-balance-modal"
          >
            <Wallet className="w-4 h-4 mr-2" />
            Баланс: ${formattedBalance}
          </Button>
          <Button 
            className="cyber-button px-3 py-2 text-sm justify-start"
            onClick={onClearFilters}
            data-testid="button-clear-filters"
          >
            Сбросить фильтры
          </Button>
          <Button 
            className="cyber-button px-3 py-2 text-sm justify-start"
            onClick={() => setIsApiKeyModalOpen(true)}
            data-testid="button-api-keys"
          >
            🔑 API Ключи
          </Button>
        </div>
      </div>
      
      {/* Модальные окна */}
      <BalanceModal 
        isOpen={isBalanceModalOpen}
        onClose={() => setIsBalanceModalOpen(false)}
      />
      <ApiKeyModal 
        isOpen={isApiKeyModalOpen}
        onClose={() => setIsApiKeyModalOpen(false)}
      />
      <TradeHistoryModal 
        isOpen={isTradeHistoryModalOpen}
        onClose={() => setIsTradeHistoryModalOpen(false)}
      />
    </HolographicPanel>
  );
}
