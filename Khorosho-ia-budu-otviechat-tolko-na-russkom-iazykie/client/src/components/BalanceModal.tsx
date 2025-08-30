import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Wallet, TrendingUp, RefreshCw, Coins, Zap } from "lucide-react";
import { HolographicPanel } from "./HolographicPanel";
import AnimatedNumber from "./AnimatedNumber";
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

interface Balance {
  id: string;
  exchange: string;
  symbol: string;
  free: string;
  locked: string;
  total: string;
  usdtValue?: string;
  lastUpdated: Date;
}

interface BalanceResponse {
  exchangeBalances: Balance[];
  totalUSDT: string;
  lastUpdated: string;
  message?: string;
  errors?: string[];
  stats?: {
    totalExchanges: number;
    successfulExchanges: number;
    totalBalances: number;
    errorCount: number;
  };
}

interface BalanceModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function BalanceModal({ isOpen, onClose }: BalanceModalProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Получение балансов БЕЗ КЭША - используем обычный GET так как фоновое обновление уже работает
  const { data: balanceData, isLoading } = useQuery({
    queryKey: ['/api/balances'],
    enabled: isOpen, // включаем только когда модал открыт
    refetchInterval: isOpen ? 1000 : false, // обновляем каждую секунду когда модал открыт
    staleTime: 0, // БЕЗ КЭША - данные всегда считаются устаревшими
    gcTime: 0, // БЕЗ КЭША - данные не кэшируются (TanStack Query v5)
    refetchOnMount: true, // всегда загружать при открытии
    refetchOnWindowFocus: true, // обновлять при фокусе окна
    refetchIntervalInBackground: false, // фоновое обновление отдельно
  }) as { data: BalanceResponse | undefined; isLoading: boolean };

  // Принудительное обновление балансов
  const refreshMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/balances/refresh', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        }
      });
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      return response.json();
    },
    onSuccess: (data: BalanceResponse) => {
      // Устанавливаем данные в кеш напрямую
      queryClient.setQueryData(['/api/balances'], data);
      // И также инвалидируем для обновления
      queryClient.invalidateQueries({ queryKey: ['/api/balances'] });
      
      if (data.errors && data.errors.length > 0) {
        toast({
          title: "⚠️ Балансы обновлены с ошибками",
          description: `${data.message || "Некоторые биржи недоступны"}`,
          className: "border-yellow-500/50 bg-black/90 text-yellow-300",
        });
      } else {
        toast({
          title: "✅ Балансы обновлены",
          description: data.message || "Получены актуальные данные с бирж",
          className: "border-cyan-500/50 bg-black/90 text-cyan-300",
        });
      }
    },
    onError: (error) => {
      console.error("❌ [BalanceModal] Ошибка обновления балансов:", error);
      toast({
        title: "❌ Ошибка обновления",
        description: `Не удалось обновить балансы: ${error instanceof Error ? error.message : 'Неизвестная ошибка'}`,
        variant: "destructive",
      });
    }
  });

  // Группировка балансов по биржам
  const balancesByExchange = balanceData?.exchangeBalances.reduce((acc, balance) => {
    if (!acc[balance.exchange]) {
      acc[balance.exchange] = [];
    }
    acc[balance.exchange].push(balance);
    return acc;
  }, {} as Record<string, Balance[]>) || {};

  const exchangeNames: Record<string, string> = {
    bingx: "BingX",
    gate: "Gate.io"
  };

  const formatBalance = (value: string) => {
    const num = parseFloat(value);
    if (num === 0) return "0";
    if (num < 0.00001) return num.toExponential(2);
    if (num < 1) return num.toFixed(6);
    if (num < 1000) return num.toFixed(4);
    if (num < 1000000) return (num / 1000).toFixed(2) + "K";
    return (num / 1000000).toFixed(2) + "M";
  };

  const formatUSDT = (value: string) => {
    const num = parseFloat(value);
    return new Intl.NumberFormat('ru-RU', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(num);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto bg-black/95 border-cyan-500/30">
        <DialogHeader>
          <DialogTitle className="text-2xl font-bold text-cyan-300 flex items-center gap-2">
            <Wallet className="w-6 h-6 text-cyan-400" />
            ФЬЮЧЕРСНЫЕ БАЛАНСЫ
          </DialogTitle>
          <p className="text-cyan-400/70 text-sm mt-2">
            Балансы фьючерсных счетов для арбитражной торговли • Автообновление каждые 3 секунды
          </p>
        </DialogHeader>

        <div className="space-y-6">
          {/* Ошибки API */}
          {balanceData?.errors && balanceData.errors.length > 0 && (
            <HolographicPanel className="p-4 border-yellow-500/50 bg-yellow-500/10">
              <div className="flex items-start gap-3">
                <div className="w-5 h-5 rounded-full bg-yellow-500/20 flex items-center justify-center flex-shrink-0">
                  <span className="text-yellow-400 text-sm">⚠️</span>
                </div>
                <div className="flex-1">
                  <h4 className="text-yellow-300 font-semibold mb-2">Проблемы с API ключами</h4>
                  <div className="space-y-1">
                    {balanceData.errors.map((error, index) => (
                      <div key={index} className="text-yellow-200/80 text-sm">
                        {error.includes('bingx') && error.includes('Incorrect apiKey') && (
                          <span>🔑 BingX: Неверный API ключ. Проверьте ключи в настройках.</span>
                        )}
                        {error.includes('gate') && error.includes('Unauthorized') && (
                          <span>🔑 Gate.io: Неавторизован. Проверьте API ключи в настройках.</span>
                        )}
                        {!error.includes('bingx') && !error.includes('gate') && (
                          <span>{error}</span>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 text-yellow-200/60 text-xs">
                    💡 Для получения балансов добавьте корректные API ключи в диалоге настроек
                  </div>
                </div>
              </div>
            </HolographicPanel>
          )}

          {/* Общий баланс */}
          <HolographicPanel className="p-6 border-cyan-500/30 bg-gradient-to-br from-cyan-500/5 to-blue-500/5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-semibold text-cyan-300 flex items-center gap-2">
                <TrendingUp className="w-5 h-5" />
                💰 Общий фьючерсный баланс
              </h3>
              <Button
                onClick={() => refreshMutation.mutate()}
                disabled={refreshMutation.isPending}
                className="cyber-button-sm"
                data-testid="button-refresh-balances"
              >
                <RefreshCw className={`w-4 h-4 mr-2 ${refreshMutation.isPending ? 'animate-spin' : ''}`} />
                {refreshMutation.isPending ? 'Обновление...' : 'Обновить'}
              </Button>
            </div>
            
            <div className="text-center">
              <div className="text-4xl font-bold text-green-400 neon-glow mb-2">
                {isLoading ? (
                  <div className="animate-pulse">---</div>
                ) : (
                  <AnimatedNumber
                    value={parseFloat(balanceData?.totalUSDT || "0")}
                    format={(val) => formatUSDT(val.toString())}
                    className="text-green-400 neon-glow"
                  />
                )}
              </div>
              <div className="text-cyan-400/80 text-sm">
                Эквивалент в USDT
              </div>
            </div>
          </HolographicPanel>

          {/* Балансы по биржам */}
          {['bingx', 'gate'].filter(exchange => balancesByExchange[exchange]).map((exchange) => {
            const balances = balancesByExchange[exchange];
            return (
            <HolographicPanel key={exchange} className="p-6">
              <h3 className="text-xl font-semibold text-cyan-300 mb-4 flex items-center gap-2">
                <Coins className="w-5 h-5" />
                {exchangeNames[exchange] || exchange}
              </h3>
              
              <div className="grid gap-4">
                {balances.map((balance) => (
                  <div 
                    key={`${balance.exchange}-${balance.symbol}`}
                    className="flex items-center justify-between p-4 rounded-lg bg-cyan-500/10 border border-cyan-500/30"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-cyan-500/20 flex items-center justify-center">
                        <span className="text-cyan-300 font-bold text-sm">
                          {balance.symbol.substring(0, 3)}
                        </span>
                      </div>
                      <div>
                        <div className="font-semibold text-white">{balance.symbol}</div>
                        <div className="text-cyan-400/70 text-sm">
                          {balance.exchange}
                        </div>
                      </div>
                    </div>
                    
                    <div className="text-right">
                      <div className="font-semibold text-white">
                        <AnimatedNumber
                          value={parseFloat(balance.total)}
                          format={(val) => formatBalance(val.toString())}
                          className="text-white"
                        />
                      </div>
                      {balance.usdtValue && parseFloat(balance.usdtValue) > 0 && (
                        <div className="text-green-400 text-sm">
                          ≈ <AnimatedNumber
                            value={parseFloat(balance.usdtValue)}
                            format={(val) => formatUSDT(val.toString())}
                            className="text-green-400"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                
                {balances.length === 0 && (
                  <div className="text-center text-cyan-400/60 py-8">
                    <div className="text-4xl mb-2">💰</div>
                    <div>Нет данных о балансе</div>
                  </div>
                )}
              </div>
            </HolographicPanel>
          );
          })}

          {/* Статистика последнего обновления */}
          {balanceData?.stats && (
            <HolographicPanel className="p-4 border-cyan-500/30 bg-cyan-500/5">
              <div className="flex items-center justify-between text-sm">
                <div className="text-cyan-300">📊 Статистика обновления:</div>
                <div className="flex gap-4 text-cyan-200/80">
                  <span>Бирж: {balanceData.stats.successfulExchanges}/{balanceData.stats.totalExchanges}</span>
                  <span>Балансов: {balanceData.stats.totalBalances}</span>
                  {balanceData.stats.errorCount > 0 && (
                    <span className="text-yellow-400">Ошибок: {balanceData.stats.errorCount}</span>
                  )}
                </div>
              </div>
              {balanceData.lastUpdated && (
                <div className="text-xs text-cyan-400/60 mt-2">
                  Последнее обновление: {new Date(balanceData.lastUpdated).toLocaleString('ru-RU')}
                </div>
              )}
            </HolographicPanel>
          )}

          {/* Если нет подключенных бирж */}
          {Object.keys(balancesByExchange).length === 0 && !isLoading && (
            <HolographicPanel className="p-8 text-center">
              <div className="text-6xl mb-4">🔌</div>
              <h3 className="text-xl font-semibold text-cyan-300 mb-2">
                Нет подключенных бирж
              </h3>
              <p className="text-cyan-400/70 mb-6">
                Добавьте API ключи для отображения балансов
              </p>
              <Button 
                onClick={() => refreshMutation.mutate()}
                className="cyber-button"
                data-testid="button-refresh-empty"
              >
                <Zap className="w-4 h-4 mr-2" />
                Попробовать загрузить
              </Button>
            </HolographicPanel>
          )}

          {/* Информация о последнем обновлении */}
          {balanceData && (
            <div className="text-center text-cyan-400/60 text-sm">
              Последнее обновление: {new Date(balanceData.lastUpdated).toLocaleString('ru-RU')}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}