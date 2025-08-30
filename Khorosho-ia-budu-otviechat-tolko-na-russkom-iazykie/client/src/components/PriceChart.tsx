import React, { useState, useEffect } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { TrendingUp, Clock, BarChart3 } from 'lucide-react';
import AnimatedNumber from './AnimatedNumber';
import type { PriceChartData, HistoricalStats } from '@shared/schema';

interface PriceChartProps {
  symbol: string;
  onClose?: () => void;
}

const PriceChart: React.FC<PriceChartProps> = ({ symbol, onClose }) => {
  const [chartData, setChartData] = useState<PriceChartData | null>(null);
  const [stats, setStats] = useState<HistoricalStats | null>(null);
  const [timeRange, setTimeRange] = useState<string>('24');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchData();
  }, [symbol, timeRange]);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [chartResponse, statsResponse] = await Promise.all([
        fetch(`/api/history/chart/${symbol}?hours=${timeRange}`),
        fetch(`/api/history/stats/${symbol}?hours=${timeRange}`)
      ]);

      if (chartResponse.ok && statsResponse.ok) {
        const [chartData, statsData] = await Promise.all([
          chartResponse.json(),
          statsResponse.json()
        ]);
        setChartData(chartData);
        setStats(statsData);
      }
    } catch (error) {
      console.error('❌ Ошибка загрузки данных графика:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp);
    return date.toLocaleString('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit'
    });
  };

  const formatPrice = (value: number) => {
    if (value >= 1) {
      return `$${value.toFixed(4)}`;
    } else {
      return `$${value.toFixed(8)}`;
    }
  };

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-background/95 border border-cyan-500/30 rounded-lg p-3 backdrop-blur-sm shadow-lg shadow-cyan-500/20">
          <p className="text-cyan-400 font-mono text-sm mb-2">{formatTime(label)}</p>
          {payload.map((entry: any, index: number) => (
            <p key={index} className="text-sm font-mono" style={{ color: entry.color }}>
              {entry.name}: {entry.name === 'Арбитраж' ? `${entry.value.toFixed(4)}%` : formatPrice(entry.value)}
            </p>
          ))}
        </div>
      );
    }
    return null;
  };

  if (loading) {
    return (
      <Card className="border-cyan-500/30 bg-background/95 backdrop-blur-sm">
        <CardHeader>
          <CardTitle className="text-cyan-400 font-mono flex items-center gap-2">
            <BarChart3 className="w-5 h-5" />
            График цен - {symbol}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center h-96">
            <div className="text-cyan-400 font-mono">Загрузка данных графика...</div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!chartData || !chartData.data.length) {
    return (
      <Card className="border-cyan-500/30 bg-background/95 backdrop-blur-sm">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-cyan-400 font-mono flex items-center gap-2">
            <BarChart3 className="w-5 h-5" />
            График цен - {symbol}
          </CardTitle>
          {onClose && (
            <Button onClick={onClose} variant="outline" size="sm" className="text-cyan-400 border-cyan-500/50">
              Закрыть
            </Button>
          )}
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center h-96">
            <div className="text-center">
              <div className="text-cyan-400 font-mono text-lg mb-2">Данные отсутствуют</div>
              <div className="text-muted-foreground text-sm">
                Исторические данные для {symbol} пока не собраны
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-cyan-500/30 bg-background/95 backdrop-blur-sm shadow-lg shadow-cyan-500/10">
      <CardHeader>
        <div className="flex flex-row items-center justify-between">
          <CardTitle className="text-cyan-400 font-mono flex items-center gap-2">
            <BarChart3 className="w-5 h-5" />
            График цен - {symbol}
          </CardTitle>
          <div className="flex items-center gap-3">
            <Select value={timeRange} onValueChange={setTimeRange}>
              <SelectTrigger className="w-32 border-cyan-500/50 text-cyan-400">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">1 час</SelectItem>
                <SelectItem value="6">6 часов</SelectItem>
                <SelectItem value="24">24 часа</SelectItem>
                <SelectItem value="168">7 дней</SelectItem>
              </SelectContent>
            </Select>
            {onClose && (
              <Button onClick={onClose} variant="outline" size="sm" className="text-cyan-400 border-cyan-500/50">
                Закрыть
              </Button>
            )}
          </div>
        </div>

        {/* Статистика */}
        {stats && stats.totalDataPoints > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4">
            <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-green-400" />
                <span className="text-green-400 font-mono text-sm">Макс. арбитраж</span>
              </div>
              <div className="text-green-400 font-mono text-lg font-bold">
                <AnimatedNumber
                  value={stats.maxArbitragePercentage}
                  format={(val) => `${val.toFixed(4)}%`}
                  className="text-green-400"
                />
              </div>
            </div>

            <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-3">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-blue-400" />
                <span className="text-blue-400 font-mono text-sm">Средний арбитраж</span>
              </div>
              <div className="text-blue-400 font-mono text-lg font-bold">
                <AnimatedNumber
                  value={stats.avgArbitragePercentage}
                  format={(val) => `${val.toFixed(4)}%`}
                  className="text-blue-400"
                />
              </div>
            </div>

            <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-red-400 rotate-180" />
                <span className="text-red-400 font-mono text-sm">Мин. арбитраж</span>
              </div>
              <div className="text-red-400 font-mono text-lg font-bold">
                <AnimatedNumber
                  value={stats.minArbitragePercentage}
                  format={(val) => `${val.toFixed(4)}%`}
                  className="text-red-400"
                />
              </div>
            </div>

            <div className="bg-cyan-500/10 border border-cyan-500/30 rounded-lg p-3">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-cyan-400" />
                <span className="text-cyan-400 font-mono text-sm">Точек данных</span>
              </div>
              <div className="text-cyan-400 font-mono text-lg font-bold">
                <AnimatedNumber
                  value={stats.totalDataPoints}
                  className="text-cyan-400"
                />
              </div>
            </div>
          </div>
        )}
      </CardHeader>

      <CardContent>
        <div className="h-96 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData.data} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(6, 182, 212, 0.1)" />
              <XAxis 
                dataKey="timestamp"
                tickFormatter={formatTime}
                stroke="rgba(6, 182, 212, 0.6)"
                fontSize={12}
                fontFamily="mono"
              />
              <YAxis 
                yAxisId="price"
                orientation="left"
                tickFormatter={formatPrice}
                stroke="rgba(6, 182, 212, 0.6)"
                fontSize={12}
                fontFamily="mono"
              />
              <YAxis 
                yAxisId="arbitrage"
                orientation="right"
                tickFormatter={(value) => `${value.toFixed(2)}%`}
                stroke="rgba(34, 197, 94, 0.6)"
                fontSize={12}
                fontFamily="mono"
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend 
                wrapperStyle={{
                  fontFamily: 'monospace',
                  fontSize: '12px'
                }}
              />
              
              <Line
                yAxisId="price"
                type="monotone"
                dataKey="bingxPrice"
                stroke="#06b6d4"
                strokeWidth={2}
                dot={false}
                name="BingX"
                connectNulls={false}
              />
              
              <Line
                yAxisId="price"
                type="monotone"
                dataKey="gatePrice"
                stroke="#f59e0b"
                strokeWidth={2}
                dot={false}
                name="Gate.io"
                connectNulls={false}
              />
              
              <Line
                yAxisId="arbitrage"
                type="monotone"
                dataKey="arbitragePercentage"
                stroke="#22c55e"
                strokeWidth={3}
                dot={false}
                name="Арбитраж"
                strokeDasharray="5 5"
                connectNulls={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-4 text-center text-xs text-muted-foreground font-mono">
          Последнее обновление: {new Date().toLocaleString('ru-RU')}
        </div>
      </CardContent>
    </Card>
  );
};

export default PriceChart;