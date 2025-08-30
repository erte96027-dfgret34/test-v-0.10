import React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { HolographicPanel } from "./HolographicPanel";
import { Badge } from "@/components/ui/badge";
import { Clock, TrendingUp, TrendingDown, RefreshCw, AlertCircle } from "lucide-react";

interface TradeOrder {
  orderId: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  type: 'MARKET' | 'LIMIT';
  quantity: string;
  price: string;
  executeQty: string;
  fee: string;
  status: string;
  createTime: string;
  updateTime: string;
}

interface TradeHistoryResponse {
  exchange: string;
  orders: TradeOrder[];
  error?: string;
}

interface TradeHistoryData {
  bingx: TradeHistoryResponse;
  gate: TradeHistoryResponse;
  stats: {
    bingx: {
      totalOrders: number;
      hasError: boolean;
      error?: string;
    };
    gate: {
      totalOrders: number;
      hasError: boolean;
      error?: string;
    };
  };
  lastUpdated: string;
}

interface TradeHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function formatDate(dateString: string): string {
  if (!dateString) return 'Н/Д';
  try {
    return new Date(dateString).toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return 'Н/Д';
  }
}

function formatNumber(value: string): string {
  if (!value || value === '0') return '0';
  const num = parseFloat(value);
  if (isNaN(num)) return value;
  
  if (num >= 1000000) {
    return (num / 1000000).toFixed(2) + 'M';
  } else if (num >= 1000) {
    return (num / 1000).toFixed(2) + 'K';
  } else if (num < 0.01 && num > 0) {
    return num.toExponential(2);
  } else {
    return num.toFixed(6);
  }
}

function ExchangeOrdersPanel({ 
  exchange, 
  orders, 
  error, 
  totalOrders 
}: { 
  exchange: string; 
  orders: TradeOrder[]; 
  error?: string; 
  totalOrders: number;
}) {
  const exchangeDisplayName = exchange === 'bingx' ? 'BingX' : 'Gate.io';
  
  if (error) {
    return (
      <HolographicPanel className="h-full">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold neon-glow flex items-center">
            {exchangeDisplayName}
            <Badge variant="destructive" className="ml-2">
              <AlertCircle className="w-3 h-3 mr-1" />
              Ошибка
            </Badge>
          </h3>
        </div>
        <div className="text-center text-cyber-light py-8">
          <AlertCircle className="w-12 h-12 mx-auto mb-3 text-red-400" />
          <p className="mb-2">Ошибка загрузки истории ордеров</p>
          <p className="text-sm text-red-400">{error}</p>
        </div>
      </HolographicPanel>
    );
  }

  if (orders.length === 0) {
    return (
      <HolographicPanel className="h-full">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold neon-glow flex items-center">
            {exchangeDisplayName}
            <Badge variant="secondary" className="ml-2">
              0 ордеров
            </Badge>
          </h3>
        </div>
        <div className="text-center text-cyber-light py-8">
          <Clock className="w-12 h-12 mx-auto mb-3" />
          <p>История ордеров пуста</p>
          <p className="text-sm">Нет данных о торговых ордерах</p>
        </div>
      </HolographicPanel>
    );
  }

  return (
    <HolographicPanel className="h-full">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-bold neon-glow flex items-center">
          {exchangeDisplayName}
          <Badge variant="outline" className="ml-2 border-neon-cyan">
            {totalOrders} ордеров
          </Badge>
        </h3>
      </div>

      <div className="space-y-2 max-h-96 overflow-y-auto">
        {orders.slice(0, 50).map((order, index) => (
          <div
            key={`${order.orderId}-${index}`}
            className="border border-cyber-gray rounded-lg p-3 hover:border-neon-cyan transition-colors bg-black/20"
            data-testid={`order-${exchange}-${index}`}
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center space-x-2">
                <Badge 
                  variant={order.side === 'BUY' ? 'default' : 'destructive'}
                  className={order.side === 'BUY' ? 'bg-green-600' : 'bg-red-600'}
                >
                  {order.side === 'BUY' ? (
                    <TrendingUp className="w-3 h-3 mr-1" />
                  ) : (
                    <TrendingDown className="w-3 h-3 mr-1" />
                  )}
                  {order.side}
                </Badge>
                <Badge variant="outline" className="text-xs">
                  {order.type}
                </Badge>
              </div>
              <span className="text-xs text-cyber-light">
                {formatDate(order.createTime)}
              </span>
            </div>
            
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div>
                <span className="text-cyber-light">Пара:</span>
                <span className="ml-1 text-neon-cyan font-mono">
                  {order.symbol}
                </span>
              </div>
              <div>
                <span className="text-cyber-light">Цена:</span>
                <span className="ml-1 font-mono">
                  ${formatNumber(order.price)}
                </span>
              </div>
              <div>
                <span className="text-cyber-light">Объём:</span>
                <span className="ml-1 font-mono">
                  {formatNumber(order.quantity)}
                </span>
              </div>
              <div>
                <span className="text-cyber-light">Исполнено:</span>
                <span className="ml-1 font-mono">
                  {formatNumber(order.executeQty)}
                </span>
              </div>
            </div>
            
            {order.fee && parseFloat(order.fee) > 0 && (
              <div className="mt-2 pt-2 border-t border-cyber-gray">
                <span className="text-xs text-cyber-light">Комиссия:</span>
                <span className="ml-1 text-xs font-mono text-yellow-400">
                  {formatNumber(order.fee)}
                </span>
              </div>
            )}
          </div>
        ))}
        
        {orders.length > 50 && (
          <div className="text-center text-xs text-cyber-light py-2">
            Показано 50 из {orders.length} ордеров
          </div>
        )}
      </div>
    </HolographicPanel>
  );
}

export function TradeHistoryModal({ isOpen, onClose }: TradeHistoryModalProps) {
  const { data: tradeHistory, isLoading, error, refetch } = useQuery<TradeHistoryData>({
    queryKey: ['/api/trade-history'],
    queryFn: async () => {
      console.log('🔥🔥🔥 [TradeHistoryModal] ВЫПОЛНЯЕМ ЗАПРОС К API! isOpen:', isOpen);
      const response = await fetch('/api/trade-history');
      console.log('📊 [TradeHistoryModal] Response status:', response.status);
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const data = await response.json();
      console.log('✅ [TradeHistoryModal] Данные получены:', JSON.stringify(data, null, 2));
      return data;
    },
    enabled: isOpen,
    refetchOnWindowFocus: false,
    staleTime: 0
  });

  // Диагностические логи убраны для улучшения производительности

  const handleRefresh = () => {
    refetch();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-6xl h-[80vh] bg-cyber-dark border-neon-cyan">
        <DialogHeader>
          <DialogTitle className="text-xl neon-glow flex items-center justify-between">
            <span className="flex items-center">
              <Clock className="mr-2" />
              История фьючерсных ордеров
            </span>
            <button
              onClick={handleRefresh}
              disabled={isLoading}
              className="cyber-button p-2 text-sm"
              data-testid="button-refresh-history"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          </DialogTitle>
        </DialogHeader>

        {isLoading ? (
          <div className="flex items-center justify-center h-64">
            <div className="text-center">
              <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-3 text-neon-cyan" />
              <p className="text-cyber-light">Загрузка истории ордеров...</p>
            </div>
          </div>
        ) : error ? (
          <div className="flex items-center justify-center h-64">
            <div className="text-center">
              <AlertCircle className="w-8 h-8 mx-auto mb-3 text-red-400" />
              <p className="text-red-400 mb-2">Ошибка загрузки данных</p>
              <p className="text-sm text-cyber-light">
                {error instanceof Error ? error.message : 'Неизвестная ошибка'}
              </p>
              <button
                onClick={handleRefresh}
                className="cyber-button mt-3 px-4 py-2 text-sm"
              >
                Повторить попытку
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 h-full">
            {/* Левая колонка - BingX */}
            <ExchangeOrdersPanel
              exchange="bingx"
              orders={tradeHistory?.bingx.orders || []}
              error={tradeHistory?.bingx.error}
              totalOrders={tradeHistory?.stats.bingx.totalOrders || 0}
            />

            {/* Правая колонка - Gate.io */}
            <ExchangeOrdersPanel
              exchange="gate"
              orders={tradeHistory?.gate.orders || []}
              error={tradeHistory?.gate.error}
              totalOrders={tradeHistory?.stats.gate.totalOrders || 0}
            />
          </div>
        )}

        {tradeHistory && !isLoading && (
          <div className="text-xs text-cyber-light text-center border-t border-cyber-gray pt-2">
            Последнее обновление: {formatDate(tradeHistory.lastUpdated)}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}