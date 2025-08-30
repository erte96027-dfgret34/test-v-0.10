import React, { useState, useMemo } from "react";
import { HolographicPanel } from "./HolographicPanel";
import { useArbitrageOpportunities } from "@/hooks/useArbitrageData";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Coins, Search, LineChart } from "lucide-react";
import DeviationChart from "./DeviationChart";
import AnimatedNumber from "./AnimatedNumber";
import { cn } from "@/lib/utils";
import type { ArbitrageOpportunity, SortOption, FilterOptions } from "@/types/arbitrage";

interface ArbitrageTableProps {
  filters: FilterOptions;
  onFiltersChange: (filters: FilterOptions) => void;
}

export const ArbitrageTable = React.memo(({ filters, onFiltersChange }: ArbitrageTableProps) => {
  const { data: opportunities, isLoading, isFetching } = useArbitrageOpportunities();
  const [sortOption, setSortOption] = useState<SortOption>('arbitrage_desc');
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);

  const filteredAndSortedData = useMemo(() => {
    if (!opportunities || opportunities.length === 0) return [];

    // Создаем стабильную копию данных с уникальными ключами на основе символа
    const stableOpportunities = opportunities.map((opportunity) => ({
      ...opportunity,
      // Используем только символ для стабильного ключа
      _stableKey: opportunity.symbol,
    }));

    let filtered = stableOpportunities.filter(opportunity => {
      if (filters.minArbitrage && opportunity.arbitragePercentage < filters.minArbitrage) return false;
      if (filters.minVolume && opportunity.volume24h < filters.minVolume) return false;
      if (filters.onlyProfit && !opportunity.isProfit) return false;
      if (filters.btcPairs && !opportunity.symbol.includes('BTC')) return false;
      if (filters.searchSymbol && !opportunity.symbol.toLowerCase().includes(filters.searchSymbol.toLowerCase())) return false;
      return true;
    });


    // Удаляем дубликаты по символу (если они есть)
    const uniqueFiltered = filtered.filter((opportunity, index, self) => 
      index === self.findIndex(op => op.symbol === opportunity.symbol)
    );

    // Sort data
    uniqueFiltered.sort((a, b) => {
      switch (sortOption) {
        case 'arbitrage_desc':
          return b.arbitragePercentage - a.arbitragePercentage;
        case 'arbitrage_asc':
          return a.arbitragePercentage - b.arbitragePercentage;
        case 'volume_desc':
          return b.volume24h - a.volume24h;
        case 'symbol_asc':
          return a.symbol.localeCompare(b.symbol);
        default:
          return 0;
      }
    });

    return uniqueFiltered;
  }, [opportunities, filters, sortOption]);

  const handleSearch = (value: string) => {
    onFiltersChange({ ...filters, searchSymbol: value });
  };

  const formatPrice = (price: number) => {
    return price.toLocaleString('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 8,
    });
  };

  const formatVolume = (volume: number) => {
    if (volume >= 1e9) return `$${(volume / 1e9).toFixed(1)}B`;
    if (volume >= 1e6) return `$${(volume / 1e6).toFixed(1)}M`;
    if (volume >= 1e3) return `$${(volume / 1e3).toFixed(1)}K`;
    return `$${volume.toFixed(0)}`;
  };

  const getProfitClass = (percentage: number) => {
    if (percentage > 1) return "profit-glow";
    if (percentage > 0) return "text-yellow-400";
    return "loss-glow";
  };

  const getStatusDot = (percentage: number) => {
    if (percentage > 1) return "bg-neon-green";
    if (percentage > 0) return "bg-yellow-400";
    return "bg-neon-red";
  };

  if (isLoading) {
    return (
      <HolographicPanel>
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-cyber-gray rounded"></div>
          <div className="h-96 bg-cyber-gray rounded"></div>
        </div>
      </HolographicPanel>
    );
  }

  return (
    <HolographicPanel>
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 gap-4">
        <h3 className="text-xl font-bold neon-glow">
          <Coins className="inline mr-2" />
          АРБИТРАЖНЫЕ ВОЗМОЖНОСТИ
        </h3>
        
        <div className="flex flex-wrap gap-3">
          <Select value={sortOption} onValueChange={(value: SortOption) => setSortOption(value)}>
            <SelectTrigger 
              className="bg-cyber-panel border-neon-cyan text-neon-cyan focus:ring-neon-cyan w-48"
              data-testid="select-sort"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-cyber-panel border-neon-cyan">
              <SelectItem value="arbitrage_desc">По арбитражу ↓</SelectItem>
              <SelectItem value="arbitrage_asc">По арбитражу ↑</SelectItem>
              <SelectItem value="volume_desc">По объёму ↓</SelectItem>
              <SelectItem value="symbol_asc">По символу A-Z</SelectItem>
            </SelectContent>
          </Select>
          
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-cyber-light" />
            <Input
              type="text"
              placeholder="Поиск символа..."
              className="bg-cyber-panel border-neon-cyan text-neon-cyan placeholder:text-cyber-light focus:ring-neon-cyan pl-10"
              value={filters.searchSymbol || ''}
              onChange={(e) => handleSearch(e.target.value)}
              data-testid="input-search"
            />
          </div>
        </div>
      </div>

      <div className="overflow-hidden" style={{ height: '600px' }}>
        <div className="overflow-y-auto scrollbar-cyber" style={{ width: '100%', height: '600px' }}>
          <table className="w-full text-sm" style={{ tableLayout: 'fixed', width: '100%', minWidth: '800px' }}>
          <thead className="sticky top-0 bg-cyber-darker z-10">
            <tr className="border-b border-neon-cyan">
              <th className="text-left p-3 text-neon-orange font-semibold" style={{ width: '140px' }}>СИМВОЛ</th>
              <th className="text-right p-3 text-neon-orange font-semibold" style={{ width: '100px' }}>MEXC ЦЕНА</th>
              <th className="text-right p-3 text-neon-orange font-semibold" style={{ width: '120px' }}>BINGX ЦЕНА</th>
              <th className="text-right p-3 text-neon-orange font-semibold" style={{ width: '120px' }}>GATE.IO ЦЕНА</th>
              <th className="text-right p-3 text-neon-orange font-semibold" style={{ width: '100px' }}>АРБИТРАЖ %</th>
              <th className="text-center p-3 text-neon-orange font-semibold" style={{ width: '80px' }}>ДЕЙСТВИЯ</th>
            </tr>
          </thead>
          <tbody>
            {filteredAndSortedData.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center p-8 text-cyber-light">
                  {(isLoading && !opportunities) 
                    ? "Загрузка данных..." 
                    : "Нет данных, соответствующих фильтрам"
                  }
                </td>
              </tr>
            ) : (
              filteredAndSortedData.map((opportunity, index) => (
                <tr 
                  key={opportunity._stableKey} 
                  className="data-row border-b border-cyber-gray h-12"
                  data-testid={`row-${opportunity.symbol}`}
                >
                  <td className="p-3" style={{ width: '140px' }}>
                    <div className="flex items-center space-x-2" style={{ overflow: 'hidden' }}>
                      <div 
                        className={cn(
                          "w-2 h-2 rounded-full animate-pulse flex-shrink-0",
                          getStatusDot(opportunity.arbitragePercentage)
                        )}
                      />
                      <span className="font-bold text-neon-cyan" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {opportunity.symbol}
                      </span>
                    </div>
                  </td>
                  <td className="p-3 text-right font-mono" style={{ width: '100px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <AnimatedNumber
                      value={opportunity.mexcPrice || 0}
                      format={formatPrice}
                      className={`${opportunity.mexcPrice && opportunity.mexcPrice > 0 ? 'neutral-glow' : 'text-gray-500'}`}
                      enableAnimation={!!(opportunity.mexcPrice && opportunity.mexcPrice > 0)}
                    >
                      <span 
                        data-testid={`text-mexc-price-${opportunity.symbol}`}
                        title={opportunity.mexcPrice && opportunity.mexcPrice > 0 ? '' : 'Не торгуется на MEXC'}
                      >
                        {opportunity.mexcPrice && opportunity.mexcPrice > 0
                          ? formatPrice(opportunity.mexcPrice)
                          : '—'
                        }
                      </span>
                    </AnimatedNumber>
                  </td>
                  <td className="p-3 text-right font-mono neutral-glow" style={{ width: '120px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <AnimatedNumber
                      value={opportunity.bingxPrice || 0}
                      format={formatPrice}
                      className="neutral-glow"
                      enableAnimation={!!(opportunity.bingxPrice > 0)}
                    >
                      {opportunity.bingxPrice > 0 ? formatPrice(opportunity.bingxPrice) : '—'}
                    </AnimatedNumber>
                  </td>
                  <td className="p-3 text-right font-mono neutral-glow" style={{ width: '120px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <AnimatedNumber
                      value={opportunity.gatePrice || 0}
                      format={formatPrice}
                      className="neutral-glow"
                      enableAnimation={!!(opportunity.gatePrice > 0)}
                    >
                      {opportunity.gatePrice > 0 ? formatPrice(opportunity.gatePrice) : '—'}
                    </AnimatedNumber>
                  </td>
                  <td className="p-3 text-right" style={{ width: '100px' }}>
                    <AnimatedNumber
                      value={opportunity.arbitragePercentage}
                      className={cn("font-bold", getProfitClass(opportunity.arbitragePercentage))}
                      enableAnimation={true}
                    >
                      <span 
                        data-testid={`arbitrage-${opportunity.symbol}`}
                      >
                        {opportunity.arbitragePercentage.toFixed(2)}%
                      </span>
                    </AnimatedNumber>
                  </td>
                  <td className="p-3 text-center" style={{ width: '80px' }}>
                    <div className="flex gap-2 justify-center">
                      <Button 
                        onClick={() => setSelectedSymbol(opportunity.symbol)}
                        className="cyber-button-secondary px-2 py-1 text-xs"
                        data-testid={`button-chart-${opportunity.symbol}`}
                        title="Посмотреть график цен"
                      >
                        <LineChart className="w-4 h-4" />
                      </Button>
                      <Button 
                        className={cn(
                          "cyber-button px-3 py-1 text-xs",
                          !opportunity.isProfit && "opacity-50 cursor-not-allowed"
                        )}
                        disabled={!opportunity.isProfit}
                        data-testid={`button-trade-${opportunity.symbol}`}
                      >
                        {opportunity.isProfit ? "ТОРГОВАТЬ" : "НЕТ АРБИТРАЖА"}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
          </table>
        </div>
      </div>

      {/* График цен */}
      {selectedSymbol && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-cyber-darker/95 border-2 border-cyan-500/50 rounded-lg shadow-2xl shadow-cyan-500/20 max-w-6xl w-full max-h-[90vh] overflow-auto">
            <DeviationChart 
              symbol={selectedSymbol}
              onClose={() => setSelectedSymbol(null)}
            />
          </div>
        </div>
      )}
    </HolographicPanel>
  );
});
