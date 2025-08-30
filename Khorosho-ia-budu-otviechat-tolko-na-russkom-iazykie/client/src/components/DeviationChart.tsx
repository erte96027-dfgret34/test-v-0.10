import React, { useState, useEffect, useMemo } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine, ReferenceArea, ReferenceDot } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { TrendingUp, Clock, X, ZoomIn, ZoomOut, RotateCcw, Eye, EyeOff } from 'lucide-react';
import AnimatedNumber from './AnimatedNumber';

interface DeviationChartProps {
  symbol: string;
  onClose?: () => void;
}

interface ChartDataPoint {
  timestamp: string;
  bingxDeviation: number | null;
  gateDeviation: number | null;
  mexcDeviation: number | null;
  arbitragePercentage: number;
  bingxPrice?: number | null;
  gatePrice?: number | null;
  mexcPrice?: number | null;
  averagePrice?: number;
  volume?: number;
}

type ViewMode = 'deviations' | 'prices' | 'dual';
type TimeRange = '1h' | '6h' | '24h' | '7d';
type TimeFrame = '1h' | '4h' | '24h' | '7d';

const DeviationChart: React.FC<DeviationChartProps> = ({ symbol, onClose }) => {
  const [chartData, setChartData] = useState<ChartDataPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [selectedPoint, setSelectedPoint] = useState<ChartDataPoint | null>(null);
  const [timeFrameStats, setTimeFrameStats] = useState<TimeFrame>('24h');
  
  // Новые состояния для улучшений
  const [viewMode, setViewMode] = useState<ViewMode>('deviations');
  const [timeRange, setTimeRange] = useState<TimeRange>('6h');
  const [visibleExchanges, setVisibleExchanges] = useState({ bingx: true, gate: true, mexc: true });
  const [isZoomed, setIsZoomed] = useState(false);
  const [crosshairData, setCrosshairData] = useState<any>(null);
  
  // Определяем какие биржи есть для этой монеты
  const availableExchanges = useMemo(() => {
    if (chartData.length === 0) return { bingx: false, gate: false, mexc: false };
    
    // Проверяем есть ли хотя бы одно не-null значение для каждой биржи
    const hasBingx = chartData.some(point => point.bingxDeviation !== null);
    const hasGate = chartData.some(point => point.gateDeviation !== null);
    const hasMexc = chartData.some(point => point.mexcDeviation !== null);
    
    return { bingx: hasBingx, gate: hasGate, mexc: hasMexc };
  }, [chartData]);

  useEffect(() => {
    fetchData(true); // Первая загрузка
    const interval = setInterval(() => fetchData(false), 2000); // Обновляем каждые 2 секунды синхронно с ценами
    return () => clearInterval(interval);
  }, [symbol]);

  const fetchData = async (isInitial = false) => {
    try {
      // Показываем загрузку только при первой загрузке
      if (isInitial) {
        setLoading(true);
        setIsInitialLoad(true);
      }
      
      const response = await fetch(`/api/history/deviation/${symbol}`);
      
      if (response.ok) {
        const data = await response.json();
        setChartData(data.data || []);
      }
    } catch (error) {
      console.error('❌ Ошибка загрузки данных графика отклонений:', error);
    } finally {
      if (isInitial) {
        setLoading(false);
        setIsInitialLoad(false);
      }
    }
  };

  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('ru-RU', {
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const formatPercent = (value: number) => {
    return `${value > 0 ? '+' : ''}${value.toFixed(2)}%`;
  };

  const formatPrice = (value: number) => {
    return `$${value.toFixed(6)}`;
  };

  // Функция для расчета домена оси Y в режиме цен (75% амплитуды)
  const getPriceDomain = () => {
    if ((viewMode !== 'prices' && viewMode !== 'dual') || chartData.length === 0) {
      return ['dataMin - 0.1', 'dataMax + 0.1'];
    }

    // Собираем все ценовые значения
    const allPrices: number[] = [];
    chartData.forEach(point => {
      if (visibleExchanges.mexc && point.mexcPrice) allPrices.push(point.mexcPrice);
      if (visibleExchanges.bingx && point.bingxPrice) allPrices.push(point.bingxPrice);
      if (visibleExchanges.gate && point.gatePrice) allPrices.push(point.gatePrice);
    });

    if (allPrices.length === 0) {
      return ['dataMin - 0.1', 'dataMax + 0.1'];
    }

    const minPrice = Math.min(...allPrices);
    const maxPrice = Math.max(...allPrices);
    const originalRange = maxPrice - minPrice;
    
    // Расширяем диапазон так, чтобы данные занимали 75% высоты
    const expandedRange = originalRange * (100 / 75); // 1.333...
    const padding = (expandedRange - originalRange) / 2;
    
    const newMin = minPrice - padding;
    const newMax = maxPrice + padding;
    
    return [newMin, newMax];
  };

  // Функция для расчета домена оси Y в режиме отклонений (75% амплитуды)
  const getDeviationDomain = () => {
    if (viewMode !== 'deviations' || chartData.length === 0) {
      return ['dataMin - 0.1', 'dataMax + 0.1'];
    }

    // Собираем все значения отклонений
    const allDeviations: number[] = [];
    chartData.forEach(point => {
      if (visibleExchanges.mexc && point.mexcDeviation !== null) allDeviations.push(point.mexcDeviation);
      if (visibleExchanges.bingx && point.bingxDeviation !== null) allDeviations.push(point.bingxDeviation);
      if (visibleExchanges.gate && point.gateDeviation !== null) allDeviations.push(point.gateDeviation);
    });

    if (allDeviations.length === 0) {
      return ['dataMin - 0.1', 'dataMax + 0.1'];
    }

    const minDeviation = Math.min(...allDeviations);
    const maxDeviation = Math.max(...allDeviations);
    const originalRange = maxDeviation - minDeviation;
    
    // Расширяем диапазон так, чтобы данные занимали 75% высоты
    const expandedRange = originalRange * (100 / 75); // 1.333...
    const padding = (expandedRange - originalRange) / 2;
    
    const newMin = minDeviation - padding;
    const newMax = maxDeviation + padding;
    
    return [newMin, newMax];
  };

  // Универсальная функция для расчета домена в зависимости от режима
  const getDynamicDomain = () => {
    if (viewMode === 'prices') {
      return getPriceDomain();
    } else if (viewMode === 'deviations') {
      return getDeviationDomain();
    }
    return ['dataMin - 0.1', 'dataMax + 0.1'];
  };

  // Функция для расчета уровня линии поддержки/сопротивления на графике отклонений
  const calculateSupportResistanceLevel = useMemo(() => {
    if (chartData.length === 0) return null;

    // Собираем все положительные отклонения (только вершины спреда)
    const positiveDeviations: number[] = [];
    chartData.forEach(point => {
      if (visibleExchanges.mexc && point.mexcDeviation !== null && point.mexcDeviation > 0) {
        positiveDeviations.push(point.mexcDeviation);
      }
      if (visibleExchanges.bingx && point.bingxDeviation !== null && point.bingxDeviation > 0) {
        positiveDeviations.push(point.bingxDeviation);
      }
      if (visibleExchanges.gate && point.gateDeviation !== null && point.gateDeviation > 0) {
        positiveDeviations.push(point.gateDeviation);
      }
    });

    if (positiveDeviations.length < 4) return null;

    // Сортируем по убыванию
    positiveDeviations.sort((a, b) => b - a);
    
    // Функция для подсчета пересечений с временным фильтром (минимум 2 минуты между касаниями)
    const countTouches = (level: number, tolerance = 0.02) => {
      const allDeviations: Array<{value: number, timestamp: string}> = [];
      chartData.forEach(point => {
        if (visibleExchanges.mexc && point.mexcDeviation !== null && point.mexcDeviation > 0) {
          allDeviations.push({value: point.mexcDeviation, timestamp: point.timestamp});
        }
        if (visibleExchanges.bingx && point.bingxDeviation !== null && point.bingxDeviation > 0) {
          allDeviations.push({value: point.bingxDeviation, timestamp: point.timestamp});
        }
        if (visibleExchanges.gate && point.gateDeviation !== null && point.gateDeviation > 0) {
          allDeviations.push({value: point.gateDeviation, timestamp: point.timestamp});
        }
      });
      
      // Находим касания уровня с учетом толерантности
      const potentialTouches = allDeviations.filter(dev => 
        Math.abs(dev.value - level) <= tolerance
      );
      
      if (potentialTouches.length < 4) return 0;
      
      // Сортируем касания по времени
      potentialTouches.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
      
      // Фильтруем касания с временным интервалом минимум 2 минуты
      const significantTouches = [];
      let lastTouchTime = 0;
      const minInterval = 2 * 60 * 1000; // 2 минуты в миллисекундах
      
      for (const touch of potentialTouches) {
        const touchTime = new Date(touch.timestamp).getTime();
        
        if (touchTime - lastTouchTime >= minInterval || significantTouches.length === 0) {
          significantTouches.push(touch);
          lastTouchTime = touchTime;
        }
      }
      
      return significantTouches.length;
    };

    // Ищем уровень на максимальных значениях, который касается минимум 4 раз
    let bestLevel = null;
    let bestTouches = 0;
    
    // Сортируем отклонения и берем топ 20% для анализа максимальных значений
    const sortedDeviations = positiveDeviations.slice().sort((a, b) => b - a);
    const topPercentile = Math.ceil(sortedDeviations.length * 0.2); // Топ 20%
    const maxDeviations = sortedDeviations.slice(0, Math.max(topPercentile, 10)); // Минимум 10 значений
    
    // Проверяем уровни только среди максимальных значений
    const maxDeviation = Math.max(...maxDeviations);
    const minMaxDeviation = Math.min(...maxDeviations);
    const step = (maxDeviation - minMaxDeviation) / 20; // Меньше шагов для фокуса на максимумах
    
    // Начинаем с самого высокого уровня
    for (let level = maxDeviation; level >= minMaxDeviation; level -= step) {
      const touches = countTouches(level);
      
      if (touches >= 4) {
        // Приоритет отдаем самому высокому уровню с достаточным количеством касаний
        if (bestLevel === null || level > bestLevel) {
          bestLevel = level;
          bestTouches = touches;
        }
      }
    }
    
    // Если не нашли уровень среди максимумов, используем самое высокое значение с допуском
    if (bestLevel === null && positiveDeviations.length >= 4) {
      const highestLevel = Math.max(...positiveDeviations);
      const touches = countTouches(highestLevel, 0.05); // Увеличиваем толерантность для максимумов
      if (touches >= 4) {
        bestLevel = highestLevel;
      }
    }

    return bestLevel;
  }, [chartData, visibleExchanges]);

  // Функция для расчета линии минимального спреда (8 касаний, инвертированная логика)
  const calculateMinSupportResistanceLevel = useMemo(() => {
    if (chartData.length === 0) return null;

    // Собираем все абсолютные значения отклонений (минимальный спред = ближе к нулю)
    const absoluteDeviations: number[] = [];
    chartData.forEach(point => {
      if (visibleExchanges.mexc && point.mexcDeviation !== null) {
        absoluteDeviations.push(Math.abs(point.mexcDeviation));
      }
      if (visibleExchanges.bingx && point.bingxDeviation !== null) {
        absoluteDeviations.push(Math.abs(point.bingxDeviation));
      }
      if (visibleExchanges.gate && point.gateDeviation !== null) {
        absoluteDeviations.push(Math.abs(point.gateDeviation));
      }
    });

    if (absoluteDeviations.length < 8) return null;

    // Сортируем по возрастанию (самые близкие к нулю первыми - минимальный спред)
    absoluteDeviations.sort((a, b) => a - b);
    
    // Функция для подсчета пересечений с временным фильтром для минимального спреда
    const countTouchesMin = (level: number, tolerance = 0.02) => {
      const allDeviations: Array<{value: number, timestamp: string}> = [];
      chartData.forEach(point => {
        if (visibleExchanges.mexc && point.mexcDeviation !== null) {
          allDeviations.push({value: Math.abs(point.mexcDeviation), timestamp: point.timestamp});
        }
        if (visibleExchanges.bingx && point.bingxDeviation !== null) {
          allDeviations.push({value: Math.abs(point.bingxDeviation), timestamp: point.timestamp});
        }
        if (visibleExchanges.gate && point.gateDeviation !== null) {
          allDeviations.push({value: Math.abs(point.gateDeviation), timestamp: point.timestamp});
        }
      });
      
      // Находим касания уровня с учетом толерантности
      const potentialTouches = allDeviations.filter(dev => 
        Math.abs(dev.value - level) <= tolerance
      );
      
      if (potentialTouches.length < 8) return 0;
      
      // Сортируем касания по времени
      potentialTouches.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
      
      // Фильтруем касания с временным интервалом минимум 2 минуты
      const significantTouches = [];
      let lastTouchTime = 0;
      const minInterval = 2 * 60 * 1000; // 2 минуты в миллисекундах
      
      for (const touch of potentialTouches) {
        const touchTime = new Date(touch.timestamp).getTime();
        
        if (touchTime - lastTouchTime >= minInterval || significantTouches.length === 0) {
          significantTouches.push(touch);
          lastTouchTime = touchTime;
        }
      }
      
      return significantTouches.length;
    };

    // Ищем уровень минимального спреда с минимум 8 касаниями
    let bestLevel = null;
    let bestTouches = 0;
    
    // Берем нижние 30% для анализа минимального спреда (ближе к нулю)
    const bottomPercentile = Math.ceil(absoluteDeviations.length * 0.3); // Нижние 30%
    const minSpreadValues = absoluteDeviations.slice(0, Math.max(bottomPercentile, 10)); // Минимум 10 значений
    
    // Проверяем уровни минимального спреда
    const minSpread = Math.min(...minSpreadValues);
    const maxMinSpread = Math.max(...minSpreadValues);
    const step = (maxMinSpread - minSpread) / 15; // Меньше шагов для фокуса на минимальном спреде
    
    // Начинаем с самого минимального спреда (ближе к нулю)
    for (let level = minSpread; level <= maxMinSpread; level += step) {
      const touches = countTouchesMin(level);
      
      if (touches >= 8) {
        // Приоритет отдаем самому низкому спреду (ближе к нулю)
        if (bestLevel === null || level < bestLevel) {
          bestLevel = level;
          bestTouches = touches;
        }
      }
    }
    
    // Если не нашли уровень, используем минимальный спред с допуском
    if (bestLevel === null && absoluteDeviations.length >= 8) {
      const minimalSpread = Math.min(...absoluteDeviations);
      const touches = countTouchesMin(minimalSpread, 0.05); // Увеличиваем толерантность
      if (touches >= 8) {
        bestLevel = minimalSpread;
      }
    }

    return bestLevel;
  }, [chartData, visibleExchanges]);

  // Функция для расчета торговых сигналов
  const calculateTradingSignals = useMemo(() => {
    if (!calculateSupportResistanceLevel || !calculateMinSupportResistanceLevel || chartData.length < 2) {
      return { signals: [], roi: 0, totalTrades: 0, successfulTrades: 0, winRate: 0 };
    }

    // Фильтрация данных по выбранному таймфрейму
    const now = new Date();
    let startTime;
    switch (timeFrameStats) {
      case '1h':
        startTime = new Date(now.getTime() - 1 * 60 * 60 * 1000);
        break;
      case '4h':
        startTime = new Date(now.getTime() - 4 * 60 * 60 * 1000);
        break;
      case '24h':
        startTime = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        break;
      case '7d':
        startTime = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
    }

    // Фильтруем данные по таймфрейму
    const filteredData = chartData.filter(point => 
      new Date(point.timestamp) >= startTime
    );

    if (filteredData.length < 2) {
      return { signals: [], roi: 0, totalTrades: 0, successfulTrades: 0, winRate: 0 };
    }

    const signals: Array<{
      timestamp: string;
      type: 'entry' | 'exit';
      price: number;
      exchange: 'mexc' | 'bingx' | 'gate';
      deviation: number;
      lineValue: number;
    }> = [];

    let totalRoi = 0;
    let totalTrades = 0;
    let successfulTrades = 0;
    let waitingForExit = false; // Ждем ли красную точку выхода
    let currentEntry: typeof signals[0] | null = null;
    const exchangeFees = { mexc: 0.02, bingx: 0.045, gate: 0.03 }; // Комиссии в %

    // Собираем все пересечения по времени
    const allCrossings: Array<{
      timestamp: string;
      exchange: 'mexc' | 'bingx' | 'gate';
      price: number;
      crossingType: 'green-upper' | 'green-lower' | 'red-upper' | 'red-lower';
      lineValue: number;
    }> = [];

    for (let i = 1; i < filteredData.length; i++) {
      const currentPoint = filteredData[i];
      const prevPoint = filteredData[i - 1];

      (['mexc', 'bingx', 'gate'] as const).forEach(exchange => {
        if (!visibleExchanges[exchange]) return;

        const currentDev = currentPoint[`${exchange}Deviation` as keyof typeof currentPoint] as number | null;
        const prevDev = prevPoint[`${exchange}Deviation` as keyof typeof prevPoint] as number | null;
        
        if (currentDev === null || prevDev === null) return;

        // Проверяем пересечения зеленых линий (максимальные отклонения)
        const crossesUpperGreen = (prevDev < calculateSupportResistanceLevel && currentDev >= calculateSupportResistanceLevel) ||
                                  (prevDev > calculateSupportResistanceLevel && currentDev <= calculateSupportResistanceLevel);
        
        const crossesLowerGreen = (prevDev < -calculateSupportResistanceLevel && currentDev >= -calculateSupportResistanceLevel) ||
                                  (prevDev > -calculateSupportResistanceLevel && currentDev <= -calculateSupportResistanceLevel);

        // Проверяем пересечения красных линий (минимальные отклонения)
        const crossesUpperRed = (prevDev < calculateMinSupportResistanceLevel && currentDev >= calculateMinSupportResistanceLevel) ||
                                (prevDev > calculateMinSupportResistanceLevel && currentDev <= calculateMinSupportResistanceLevel);
        
        const crossesLowerRed = (prevDev < -calculateMinSupportResistanceLevel && currentDev >= -calculateMinSupportResistanceLevel) ||
                               (prevDev > -calculateMinSupportResistanceLevel && currentDev <= -calculateMinSupportResistanceLevel);

        // Добавляем все пересечения в массив
        if (crossesUpperGreen) {
          allCrossings.push({
            timestamp: currentPoint.timestamp,
            exchange,
            price: currentPoint[`${exchange}Price` as keyof typeof currentPoint] as number,
            crossingType: 'green-upper',
            lineValue: calculateSupportResistanceLevel
          });
        }
        if (crossesLowerGreen) {
          allCrossings.push({
            timestamp: currentPoint.timestamp,
            exchange,
            price: currentPoint[`${exchange}Price` as keyof typeof currentPoint] as number,
            crossingType: 'green-lower',
            lineValue: -calculateSupportResistanceLevel
          });
        }
        if (crossesUpperRed) {
          allCrossings.push({
            timestamp: currentPoint.timestamp,
            exchange,
            price: currentPoint[`${exchange}Price` as keyof typeof currentPoint] as number,
            crossingType: 'red-upper',
            lineValue: calculateMinSupportResistanceLevel
          });
        }
        if (crossesLowerRed) {
          allCrossings.push({
            timestamp: currentPoint.timestamp,
            exchange,
            price: currentPoint[`${exchange}Price` as keyof typeof currentPoint] as number,
            crossingType: 'red-lower',
            lineValue: -calculateMinSupportResistanceLevel
          });
        }
      });
    }

    // Сортируем по времени (слева направо)
    allCrossings.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

    // Проходим по всем пересечениям слева направо
    for (const crossing of allCrossings) {
      const isGreenCrossing = crossing.crossingType.startsWith('green');
      const isRedCrossing = crossing.crossingType.startsWith('red');

      // Если ждем выход и пришло зеленое пересечение - игнорируем
      if (waitingForExit && isGreenCrossing) continue;

      // Если не ждем выход и пришло красное пересечение - игнорируем
      if (!waitingForExit && isRedCrossing) continue;

      if (isGreenCrossing && !waitingForExit) {
        // Создаем зеленую точку входа
        const entrySignal = {
          timestamp: crossing.timestamp,
          type: 'entry' as const,
          price: crossing.price,
          exchange: crossing.exchange,
          deviation: crossing.lineValue,
          lineValue: crossing.lineValue
        };
        
        signals.push(entrySignal);
        currentEntry = entrySignal;
        waitingForExit = true;
        
      } else if (isRedCrossing && waitingForExit && currentEntry) {
        // Создаем красную точку выхода
        const exitSignal = {
          timestamp: crossing.timestamp,
          type: 'exit' as const,
          price: crossing.price,
          exchange: crossing.exchange,
          deviation: crossing.lineValue,
          lineValue: crossing.lineValue
        };
        
        signals.push(exitSignal);

        // Вычисляем ROI для завершенной сделки
        const entryValue = Math.abs(currentEntry.lineValue); // Размер отклонения на входе
        const exitValue = Math.abs(exitSignal.lineValue);    // Размер отклонения на выходе
        
        // ROI = разность между максимальным спредом (зеленая линия) и минимальным спредом (красная линия)
        const spreadMove = entryValue - exitValue; // В процентах
        const fees = exchangeFees[currentEntry.exchange as keyof typeof exchangeFees] * 2; // Вход + выход
        const netRoi = spreadMove - fees;
        
        totalRoi += netRoi;
        totalTrades++;
        if (netRoi > 0) successfulTrades++;
        
        // Сбрасываем состояние для следующей сделки
        waitingForExit = false;
        currentEntry = null;
      }
    }

    return { 
      signals, 
      roi: totalRoi, 
      totalTrades, 
      successfulTrades,
      winRate: totalTrades > 0 ? (successfulTrades / totalTrades * 100) : 0
    };
  }, [chartData, calculateSupportResistanceLevel, calculateMinSupportResistanceLevel, visibleExchanges, timeFrameStats]);

  const getHighSpreadAreas = () => {
    const areas = [];
    let start = null;
    
    for (let i = 0; i < chartData.length; i++) {
      const point = chartData[i];
      if (point.arbitragePercentage > 1) {
        if (start === null) start = point.timestamp;
      } else {
        if (start !== null) {
          areas.push({ start, end: chartData[i-1]?.timestamp || start });
          start = null;
        }
      }
    }
    
    if (start !== null) {
      areas.push({ start, end: chartData[chartData.length - 1]?.timestamp || start });
    }
    
    return areas;
  };

  const toggleExchange = (exchange: 'bingx' | 'gate' | 'mexc') => {
    setVisibleExchanges(prev => ({
      ...prev,
      [exchange]: !prev[exchange]
    }));
  };

  const handleChartClick = (data: any) => {
    if (data && data.activePayload && data.activePayload.length > 0) {
      const clickedData = data.activePayload[0].payload;
      setSelectedPoint(clickedData);
    }
  };

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      // Находим отклонения всех бирж для расчета максимального спреда
      const bingxData = payload.find((p: any) => p.dataKey === 'bingxDeviation');
      const gateData = payload.find((p: any) => p.dataKey === 'gateDeviation');
      const mexcData = payload.find((p: any) => p.dataKey === 'mexcDeviation');
      
      // Рассчитываем максимальный спред между всеми биржами
      let spreadPercent = 0;
      const deviations = [bingxData?.value, gateData?.value, mexcData?.value].filter(d => d !== undefined);
      if (deviations.length >= 2) {
        const maxDev = Math.max(...deviations);
        const minDev = Math.min(...deviations);
        spreadPercent = Math.abs(maxDev - minDev);
      }
      
      return (
        <div className="bg-background/95 border border-cyan-500/30 rounded-lg p-3 backdrop-blur-sm shadow-lg shadow-cyan-500/20">
          <p className="text-cyan-400 font-mono text-sm mb-2">{formatTime(label)}</p>
          {payload.map((entry: any, index: number) => (
            <p key={index} className="text-sm font-mono" style={{ color: entry.color }}>
              {entry.dataKey === 'bingxDeviation' && `BingX: ${formatPercent(entry.value)}`}
              {entry.dataKey === 'gateDeviation' && `Gate.io: ${formatPercent(entry.value)}`}
              {entry.dataKey === 'mexcDeviation' && `MEXC: ${formatPercent(entry.value)}`}
              {entry.dataKey === 'arbitragePercentage' && `Макс спред: ${entry.value.toFixed(3)}%`}
            </p>
          ))}
          <p className="text-xs text-yellow-400 mt-1 font-mono">Спред: {spreadPercent.toFixed(2)}%</p>
        </div>
      );
    }
    return null;
  };

  const PriceTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const prices = payload.map((p: any) => p.value).filter((v: any) => v !== null && v !== undefined);
      const maxPrice = Math.max(...prices);
      const minPrice = Math.min(...prices);
      const spreadPercent = prices.length > 1 ? ((maxPrice - minPrice) / minPrice * 100) : 0;
      
      return (
        <div className="bg-background/95 border border-cyan-500/30 rounded-lg p-3 backdrop-blur-sm shadow-lg shadow-cyan-500/20">
          <p className="text-cyan-400 font-mono text-sm mb-2">{formatTime(label)}</p>
          {payload.map((entry: any, index: number) => (
            <p key={index} className="text-sm font-mono" style={{ color: entry.color }}>
              {entry.dataKey === 'bingxPrice' && entry.value && `BingX: ${formatPrice(entry.value)}`}
              {entry.dataKey === 'gatePrice' && entry.value && `Gate.io: ${formatPrice(entry.value)}`}
              {entry.dataKey === 'mexcPrice' && entry.value && `MEXC: ${formatPrice(entry.value)}`}
            </p>
          ))}
          {spreadPercent > 0 && (
            <p className="text-xs text-yellow-400 mt-1 font-mono">Спред: {spreadPercent.toFixed(2)}%</p>
          )}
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
            <TrendingUp className="w-5 h-5" />
            График отклонений - {symbol}
            {onClose && (
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={onClose}
                className="ml-auto text-gray-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </Button>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center h-96">
            <div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-cyan-400 mx-auto mb-4"></div>
              <p className="text-cyan-400 font-mono">Загрузка графика отклонений...</p>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-cyan-500/30 bg-background/95 backdrop-blur-sm">
      <CardHeader>
        <div className="flex items-center justify-between w-full">
          <div className="flex items-center gap-4">
            <CardTitle className="text-cyan-400 font-mono flex items-center gap-2">
              <TrendingUp className="w-5 h-5" />
              График отклонений - {symbol}
            </CardTitle>
            
            {/* Селектор таймфрейма и статистика */}
            <div className="flex items-center gap-4 text-sm">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-gray-400" />
                <select 
                  value={timeFrameStats}
                  onChange={(e) => setTimeFrameStats(e.target.value as TimeFrame)}
                  className="bg-gray-800 border border-gray-600 rounded-md px-3 py-1 text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="1h">1 час</option>
                  <option value="4h">4 часа</option>
                  <option value="24h">24 часа</option>
                  <option value="7d">7 дней</option>
                </select>
              </div>
              
              {/* Статистика торговых сигналов */}
              {calculateTradingSignals.totalTrades > 0 && (
                <div className="flex items-center gap-4 text-xs">
                  <div className="flex items-center gap-1">
                    <span className="text-gray-400">ROI:</span>
                    <AnimatedNumber
                      value={calculateTradingSignals.roi}
                      format={(val) => `${val >= 0 ? '+' : ''}${val.toFixed(2)}%`}
                      className={calculateTradingSignals.roi >= 0 ? "text-emerald-300 font-mono" : "text-red-300 font-mono"}
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="text-gray-400">Сделки:</span>
                    <span className="text-cyan-300 font-mono">{calculateTradingSignals.totalTrades}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="text-gray-400">Успешность:</span>
                    <AnimatedNumber
                      value={calculateTradingSignals.winRate}
                      format={(val) => `${val.toFixed(1)}%`}
                      className="text-purple-300 font-mono"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
          
          {onClose && (
            <Button 
              variant="ghost" 
              size="sm" 
              onClick={onClose}
              className="text-gray-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </Button>
          )}
        </div>
        
        {/* Управляющие элементы */}
        <div className="flex flex-wrap gap-4 mt-4">
          {/* Режимы просмотра */}
          <div className="flex gap-1">
            {(['deviations', 'prices', 'dual'] as ViewMode[]).map((mode) => (
              <Button
                key={mode}
                variant={viewMode === mode ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setViewMode(mode)}
                className={`text-xs px-3 py-1 ${viewMode === mode ? 'bg-cyan-500/20 text-cyan-300' : 'text-gray-400 hover:text-cyan-300'}`}
              >
                {mode === 'deviations' ? 'Отклонения' : mode === 'prices' ? 'Цены' : 'Двойной график'}
              </Button>
            ))}
          </div>

          {/* Переключатели бирж */}
          <div className="flex gap-2 items-center">
            {Object.entries(availableExchanges).map(([exchange, available]) => {
              if (!available) return null;
              const colors = { mexc: '#a855f7', bingx: '#ff6b35', gate: '#4ecdc4' };
              const labels = { mexc: 'MEXC', bingx: 'BingX', gate: 'Gate.io' };
              return (
                <div key={exchange} className="flex items-center gap-1">
                  <Switch 
                    checked={visibleExchanges[exchange as keyof typeof visibleExchanges]}
                    onCheckedChange={() => toggleExchange(exchange as 'bingx' | 'gate' | 'mexc')}
                    className="scale-75"
                  />
                  <span className="text-xs font-mono" style={{ color: colors[exchange as keyof typeof colors] }}>
                    {labels[exchange as keyof typeof labels]}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Временные периоды */}
          <div className="flex gap-1">
            {(['1h', '6h', '24h', '7d'] as TimeRange[]).map((period) => (
              <Button
                key={period}
                variant={timeRange === period ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setTimeRange(period)}
                className={`text-xs px-2 py-1 ${timeRange === period ? 'bg-cyan-500/20 text-cyan-300' : 'text-gray-400 hover:text-cyan-300'}`}
              >
                {period}
              </Button>
            ))}
          </div>
        </div>
      </CardHeader>
      
      <CardContent>
        {chartData.length === 0 ? (
          <div className="flex items-center justify-center h-96">
            <div className="text-orange-400 font-mono text-center">
              <Clock className="w-8 h-8 mx-auto mb-2" />
              <p>Недостаточно данных для графика</p>
              <p className="text-xs mt-1">Данные появятся через несколько минут</p>
            </div>
          </div>
        ) : (
          <>
            {viewMode === 'dual' ? (
              <div className="h-[600px] w-full flex flex-col gap-4">
                {/* Верхний график - цены */}
                <div className="h-[280px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ top: 5, right: 30, left: 60, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(6, 182, 212, 0.1)" />
                      <XAxis 
                        dataKey="timestamp" 
                        tickFormatter={formatTime} 
                        axisLine={{ stroke: 'rgba(6, 182, 212, 0.3)' }}
                        tickLine={{ stroke: 'rgba(6, 182, 212, 0.3)' }}
                        tick={{ fill: 'rgba(6, 182, 212, 0.7)', fontSize: 10 }}
                      />
                      <YAxis 
                        tickFormatter={formatPrice} 
                        axisLine={{ stroke: 'rgba(6, 182, 212, 0.3)' }}
                        tickLine={{ stroke: 'rgba(6, 182, 212, 0.3)' }}
                        tick={{ fill: 'rgba(6, 182, 212, 0.7)', fontSize: 10 }}
                        domain={getPriceDomain()}
                      />
                      <Tooltip content={<PriceTooltip />} />
                      
                      {/* Цветовые зоны для высокого спреда */}
                      {getHighSpreadAreas().map((area, idx) => (
                        <ReferenceArea
                          key={idx}
                          x1={area.start}
                          x2={area.end}
                          fill="#ef4444"
                          fillOpacity={0.1}
                        />
                      ))}
                      
                      {/* Торговые сигналы на графике цен */}
                      {calculateTradingSignals.signals.map((signal, index) => {
                        // Для графика цен используем реальную цену в момент сигнала
                        return (
                          <ReferenceDot
                            key={`signal-price-${index}`}
                            x={signal.timestamp}
                            y={signal.price}
                            r={8}
                            fill={signal.type === 'entry' ? '#22c55e' : '#ef4444'}
                            stroke="white"
                            strokeWidth={3}
                            opacity={1}
                          />
                        );
                      })}
                      
                      {visibleExchanges.mexc && availableExchanges.mexc && (
                        <Line type="monotone" dataKey="mexcPrice" stroke="#a855f7" strokeWidth={3} dot={false} connectNulls={false} />
                      )}
                      {visibleExchanges.bingx && availableExchanges.bingx && (
                        <Line type="monotone" dataKey="bingxPrice" stroke="#ff6b35" strokeWidth={3} dot={false} connectNulls={false} />
                      )}
                      {visibleExchanges.gate && availableExchanges.gate && (
                        <Line type="monotone" dataKey="gatePrice" stroke="#4ecdc4" strokeWidth={3} dot={false} connectNulls={false} />
                      )}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                
                {/* Нижний график - отклонения */}
                <div className="h-[280px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ top: 5, right: 30, left: 60, bottom: 25 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(6, 182, 212, 0.1)" />
                      <XAxis 
                        dataKey="timestamp" 
                        tickFormatter={formatTime} 
                        axisLine={{ stroke: 'rgba(6, 182, 212, 0.3)' }}
                        tickLine={{ stroke: 'rgba(6, 182, 212, 0.3)' }}
                        tick={{ fill: 'rgba(6, 182, 212, 0.7)', fontSize: 10 }}
                      />
                      <YAxis 
                        tickFormatter={formatPercent} 
                        axisLine={{ stroke: 'rgba(6, 182, 212, 0.3)' }}
                        tickLine={{ stroke: 'rgba(6, 182, 212, 0.3)' }}
                        tick={{ fill: 'rgba(6, 182, 212, 0.7)', fontSize: 10 }}
                        domain={getDeviationDomain()}
                      />
                      <Tooltip content={<CustomTooltip />} />
                      <ReferenceLine y={0} stroke="rgba(6, 182, 212, 0.8)" strokeDasharray="2 2" strokeWidth={1} opacity={0.5} />
                      
                      {/* Линия поддержки/сопротивления (максимумы, 4 касания) */}
                      {calculateSupportResistanceLevel && (
                        <ReferenceLine 
                          y={calculateSupportResistanceLevel} 
                          stroke="#22c55e" 
                          strokeWidth={2} 
                          strokeDasharray="5 5"
                          opacity={0.8}
                        />
                      )}
                      {calculateSupportResistanceLevel && (
                        <ReferenceLine 
                          y={-calculateSupportResistanceLevel} 
                          stroke="#22c55e" 
                          strokeWidth={2} 
                          strokeDasharray="5 5"
                          opacity={0.8}
                        />
                      )}
                      
                      {/* Минимальная линия поддержки/сопротивления (минимумы, 8 касаний) */}
                      {calculateMinSupportResistanceLevel && (
                        <ReferenceLine 
                          y={calculateMinSupportResistanceLevel} 
                          stroke="#ef4444" 
                          strokeWidth={2} 
                          strokeDasharray="3 3"
                          opacity={0.8}
                        />
                      )}
                      {calculateMinSupportResistanceLevel && (
                        <ReferenceLine 
                          y={-calculateMinSupportResistanceLevel} 
                          stroke="#ef4444" 
                          strokeWidth={2} 
                          strokeDasharray="3 3"
                          opacity={0.8}
                        />
                      )}
                      
                      {/* Торговые сигналы входа/выхода - только в верхней половине */}
                      {calculateTradingSignals.signals.map((signal, index) => (
                        <ReferenceDot
                          key={`signal-dual-${index}`}
                          x={signal.timestamp}
                          y={Math.abs(signal.lineValue)}
                          r={8}
                          fill={signal.type === 'entry' ? '#22c55e' : '#ef4444'}
                          stroke="white"
                          strokeWidth={3}
                          opacity={1}
                        />
                      ))}
                      
                      {/* Зеркальные торговые сигналы в нижней половине */}
                      {calculateTradingSignals.signals.map((signal, index) => (
                        <ReferenceDot
                          key={`signal-dual-mirror-${index}`}
                          x={signal.timestamp}
                          y={-Math.abs(signal.lineValue)}
                          r={8}
                          fill={signal.type === 'entry' ? '#22c55e' : '#ef4444'}
                          stroke="white"
                          strokeWidth={3}
                          opacity={0.7}
                        />
                      ))}
                      
                      {visibleExchanges.mexc && availableExchanges.mexc && (
                        <Line type="monotone" dataKey="mexcDeviation" stroke="#a855f7" strokeWidth={2} dot={false} connectNulls={false} />
                      )}
                      {visibleExchanges.bingx && availableExchanges.bingx && (
                        <Line type="monotone" dataKey="bingxDeviation" stroke="#ff6b35" strokeWidth={2} dot={false} connectNulls={false} />
                      )}
                      {visibleExchanges.gate && availableExchanges.gate && (
                        <Line type="monotone" dataKey="gateDeviation" stroke="#4ecdc4" strokeWidth={2} dot={false} connectNulls={false} />
                      )}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ) : (
              <div className="h-96 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart 
                    data={chartData} 
                    margin={{ top: 20, right: 30, left: 20, bottom: 20 }}
                    onClick={handleChartClick}
                    onMouseMove={(data) => setCrosshairData(data)}
                    onMouseLeave={() => setCrosshairData(null)}
                  >
                    <CartesianGrid 
                      strokeDasharray="3 3" 
                      stroke="rgba(6, 182, 212, 0.1)"
                      horizontal={true}
                      vertical={false}
                    />
                    <XAxis 
                      dataKey="timestamp" 
                      tickFormatter={formatTime}
                      axisLine={{ stroke: 'rgba(6, 182, 212, 0.3)' }}
                      tickLine={{ stroke: 'rgba(6, 182, 212, 0.3)' }}
                      tick={{ fill: 'rgba(6, 182, 212, 0.7)', fontSize: 11 }}
                      interval="preserveStartEnd"
                    />
                    <YAxis 
                      axisLine={{ stroke: 'rgba(6, 182, 212, 0.3)' }}
                      tickLine={{ stroke: 'rgba(6, 182, 212, 0.3)' }}
                      tick={{ fill: 'rgba(6, 182, 212, 0.7)', fontSize: 11 }}
                      tickFormatter={viewMode === 'prices' ? formatPrice : formatPercent}
                      domain={getDynamicDomain()}
                    />
                    
                    {/* Цветовые зоны для высокого спреда */}
                    {getHighSpreadAreas().map((area, idx) => (
                      <ReferenceArea
                        key={idx}
                        x1={area.start}
                        x2={area.end}
                        fill="#ef4444"
                        fillOpacity={0.1}
                      />
                    ))}
                    
                    {viewMode === 'deviations' && (
                      <ReferenceLine 
                        y={0} 
                        stroke="rgba(6, 182, 212, 0.8)" 
                        strokeWidth={1}
                        strokeDasharray="5 5"
                        label={{ value: "0% (средняя цена)", position: "right", fill: "rgba(6, 182, 212, 0.8)" }}
                      />
                    )}
                    
                    {/* Линии поддержки/сопротивления для режима отклонений */}
                    {viewMode === 'deviations' && calculateSupportResistanceLevel && (
                      <>
                        <ReferenceLine 
                          y={calculateSupportResistanceLevel} 
                          stroke="#22c55e" 
                          strokeWidth={2} 
                          strokeDasharray="5 5"
                          opacity={0.8}
                          label={{ value: `+${calculateSupportResistanceLevel.toFixed(2)}%`, position: "right", fill: "#22c55e" }}
                        />
                        <ReferenceLine 
                          y={-calculateSupportResistanceLevel} 
                          stroke="#22c55e" 
                          strokeWidth={2} 
                          strokeDasharray="5 5"
                          opacity={0.8}
                          label={{ value: `-${calculateSupportResistanceLevel.toFixed(2)}%`, position: "right", fill: "#22c55e" }}
                        />
                      </>
                    )}
                    
                    {/* Минимальные линии поддержки/сопротивления для режима отклонений */}
                    {viewMode === 'deviations' && calculateMinSupportResistanceLevel && (
                      <>
                        <ReferenceLine 
                          y={calculateMinSupportResistanceLevel} 
                          stroke="#ef4444" 
                          strokeWidth={2} 
                          strokeDasharray="3 3"
                          opacity={0.8}
                          label={{ value: `+${calculateMinSupportResistanceLevel.toFixed(2)}% (min spread)`, position: "left", fill: "#ef4444" }}
                        />
                        <ReferenceLine 
                          y={-calculateMinSupportResistanceLevel} 
                          stroke="#ef4444" 
                          strokeWidth={2} 
                          strokeDasharray="3 3"
                          opacity={0.8}
                          label={{ value: `-${calculateMinSupportResistanceLevel.toFixed(2)}% (min spread)`, position: "left", fill: "#ef4444" }}
                        />
                      </>
                    )}
                    
                    {/* Торговые сигналы для режима отклонений - только в верхней половине */}
                    {viewMode === 'deviations' && calculateTradingSignals.signals.map((signal, index) => (
                      <ReferenceDot
                        key={`signal-dev-${index}`}
                        x={signal.timestamp}
                        y={Math.abs(signal.lineValue)}
                        r={8}
                        fill={signal.type === 'entry' ? '#22c55e' : '#ef4444'}
                        stroke="white"
                        strokeWidth={3}
                        opacity={1}
                      />
                    ))}
                    
                    {/* Зеркальные торговые сигналы в нижней половине для режима отклонений */}
                    {viewMode === 'deviations' && calculateTradingSignals.signals.map((signal, index) => (
                      <ReferenceDot
                        key={`signal-dev-mirror-${index}`}
                        x={signal.timestamp}
                        y={-Math.abs(signal.lineValue)}
                        r={8}
                        fill={signal.type === 'entry' ? '#22c55e' : '#ef4444'}
                        stroke="white"
                        strokeWidth={3}
                        opacity={0.7}
                      />
                    ))}
                    
                    {/* Торговые сигналы для режима цен */}
                    {viewMode === 'prices' && calculateTradingSignals.signals.map((signal, index) => (
                      <ReferenceDot
                        key={`signal-price-${index}`}
                        x={signal.timestamp}
                        y={signal.price}
                        r={8}
                        fill={signal.type === 'entry' ? '#22c55e' : '#ef4444'}
                        stroke="white"
                        strokeWidth={3}
                        opacity={1}
                      />
                    ))}
                    
                    {/* Динамические линии для доступных бирж */}
                    {visibleExchanges.mexc && availableExchanges.mexc && (
                      <Line 
                        type="monotone" 
                        dataKey={viewMode === 'prices' ? 'mexcPrice' : 'mexcDeviation'}
                        stroke="#a855f7" 
                        strokeWidth={3}
                        dot={false}
                        activeDot={{ r: 4, stroke: '#a855f7', strokeWidth: 1, fill: '#a855f7' }}
                        name="MEXC"
                        connectNulls={false}
                        animationDuration={200}
                        animationEasing="ease-in-out"
                        isAnimationActive={false}
                      />
                    )}
                    {visibleExchanges.bingx && availableExchanges.bingx && (
                      <Line 
                        type="monotone" 
                        dataKey={viewMode === 'prices' ? 'bingxPrice' : 'bingxDeviation'}
                        stroke="#ff6b35" 
                        strokeWidth={3}
                        dot={false}
                        activeDot={{ r: 4, stroke: '#ff6b35', strokeWidth: 1, fill: '#ff6b35' }}
                        name="BingX"
                        connectNulls={false}
                        animationDuration={200}
                        animationEasing="ease-in-out"
                        isAnimationActive={false}
                      />
                    )}
                    {visibleExchanges.gate && availableExchanges.gate && (
                      <Line 
                        type="monotone" 
                        dataKey={viewMode === 'prices' ? 'gatePrice' : 'gateDeviation'}
                        stroke="#4ecdc4" 
                        strokeWidth={3}
                        dot={false}
                        activeDot={{ r: 4, stroke: '#4ecdc4', strokeWidth: 1, fill: '#4ecdc4' }}
                        name="Gate.io"
                        connectNulls={false}
                        animationDuration={200}
                        animationEasing="ease-in-out"
                        isAnimationActive={false}
                      />
                    )}
                    
                    <Tooltip content={viewMode === 'prices' ? <PriceTooltip /> : <CustomTooltip />} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
            
            {/* Улучшенная легенда с режимами отображения */}
            <div className="flex justify-center gap-4 mt-4 text-sm font-mono flex-wrap">
              {visibleExchanges.mexc && availableExchanges.mexc && (
                <div className="flex items-center gap-2">
                  <div className="w-4 h-0.5 bg-[#a855f7]"></div>
                  <span className="text-[#a855f7]">MEXC {viewMode === 'prices' ? 'цена' : 'отклонение'}</span>
                </div>
              )}
              {visibleExchanges.bingx && availableExchanges.bingx && (
                <div className="flex items-center gap-2">
                  <div className="w-4 h-0.5 bg-[#ff6b35]"></div>
                  <span className="text-[#ff6b35]">BingX {viewMode === 'prices' ? 'цена' : 'отклонение'}</span>
                </div>
              )}
              {visibleExchanges.gate && availableExchanges.gate && (
                <div className="flex items-center gap-2">
                  <div className="w-4 h-0.5 bg-[#4ecdc4]"></div>
                  <span className="text-[#4ecdc4]">Gate.io {viewMode === 'prices' ? 'цена' : 'отклонение'}</span>
                </div>
              )}
              {viewMode === 'deviations' && (
                <div className="flex items-center gap-2">
                  <div className="w-4 h-0.5 bg-cyan-400 border-dashed border-t"></div>
                  <span className="text-cyan-400">0% средняя цена</span>
                </div>
              )}
              {getHighSpreadAreas().length > 0 && (
                <div className="flex items-center gap-2">
                  <div className="w-4 h-0.5 bg-red-400 opacity-30"></div>
                  <span className="text-red-400">Зоны высокого спреда (&gt;1%)</span>
                </div>
              )}
            </div>
            
            {/* Детальная информация при клике */}
            {selectedPoint && (
              <div className="mt-6 p-4 border border-cyan-500/50 rounded-lg bg-background/80 backdrop-blur-sm">
                <div className="text-center mb-3">
                  <h4 className="text-cyan-400 font-mono font-bold text-lg">📊 АНАЛИЗ СПРЕДА</h4>
                  <p className="text-gray-400 text-sm font-mono">{formatTime(selectedPoint.timestamp)}</p>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-center">
                  {/* Арбитражный процент */}
                  <div className="bg-gradient-to-br from-green-500/20 to-emerald-600/20 border border-green-500/30 rounded-lg p-3">
                    <div className="text-green-400 font-mono text-xs mb-1">МАКС АРБИТРАЖ</div>
                    <div className="text-2xl font-bold text-green-300 font-mono">
                      <AnimatedNumber
                        value={selectedPoint.arbitragePercentage}
                        format={(val) => `${val.toFixed(3)}%`}
                        className="text-green-300"
                      />
                    </div>
                    <div className="text-xs text-green-200 mt-1">
                      {selectedPoint.arbitragePercentage > 0.5 ? '🟢 Отлично' : 
                       selectedPoint.arbitragePercentage > 0.2 ? '🟡 Хорошо' : 
                       '🔴 Мало'}
                    </div>
                  </div>
                  
                  {/* BingX отклонение */}
                  {selectedPoint.bingxDeviation !== null && (
                    <div className="bg-gradient-to-br from-orange-500/20 to-red-600/20 border border-orange-500/30 rounded-lg p-3">
                      <div className="text-orange-400 font-mono text-xs mb-1">BINGX ОТКЛОНЕНИЕ</div>
                      <div className="text-2xl font-bold text-orange-300 font-mono">
                        <AnimatedNumber
                          value={selectedPoint.bingxDeviation}
                          format={(val) => formatPercent(val)}
                          className="text-orange-300"
                        />
                      </div>
                    </div>
                  )}
                  
                  {/* Gate.io отклонение */}
                  {selectedPoint.gateDeviation !== null && (
                    <div className="bg-gradient-to-br from-teal-500/20 to-cyan-600/20 border border-teal-500/30 rounded-lg p-3">
                      <div className="text-teal-400 font-mono text-xs mb-1">GATE.IO ОТКЛОНЕНИЕ</div>
                      <div className="text-2xl font-bold text-teal-300 font-mono">
                        <AnimatedNumber
                          value={selectedPoint.gateDeviation}
                          format={(val) => formatPercent(val)}
                          className="text-teal-300"
                        />
                      </div>
                    </div>
                  )}
                  
                  {/* MEXC отклонение */}
                  {selectedPoint.mexcDeviation !== null && (
                    <div className="bg-gradient-to-br from-purple-500/20 to-violet-600/20 border border-purple-500/30 rounded-lg p-3">
                      <div className="text-purple-400 font-mono text-xs mb-1">MEXC ОТКЛОНЕНИЕ</div>
                      <div className="text-2xl font-bold text-purple-300 font-mono">
                        <AnimatedNumber
                          value={selectedPoint.mexcDeviation}
                          format={(val) => formatPercent(val)}
                          className="text-purple-300"
                        />
                      </div>
                    </div>
                  )}
                </div>
                
                <div className="mt-4 text-center">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedPoint(null)}
                    className="text-gray-400 hover:text-white"
                  >
                    <X className="w-4 h-4 mr-1" />
                    Закрыть детали
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
      
    </Card>
  );
};

export default DeviationChart;