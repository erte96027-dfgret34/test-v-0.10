import { BingXService, type BingXFuturesData } from './bingxService';
import { GateService, type GateFuturesData } from './gateService';
import { MexcService, type MexcFuturesData } from './mexcService';
import { storage } from '../storage';
import type { InsertPriceHistory, InsertArbitrageHistory } from '@shared/schema';
import { type InsertArbitrageData, type InsertApiStatus } from '@shared/schema';

export class ArbitrageService {
  private bingxService: BingXService;
  private gateService: GateService;
  private mexcService: MexcService;
  private updateInterval: NodeJS.Timeout | null = null;
  private coinListUpdateInterval: NodeJS.Timeout | null = null;
  private isRunning = false;
  private updateCount = 0;
  
  // Кэш списка монет - обновляется раз в час
  private cachedCoins: Map<string, any> = new Map();
  private lastCoinListUpdate = 0;
  private coinListUpdateFrequency = 3600000; // 1 час

  constructor() {
    this.bingxService = new BingXService();
    this.gateService = new GateService();
    this.mexcService = new MexcService();
  }

  async startMonitoring(): Promise<void> {
    if (this.isRunning) {
      return;
    }

    this.isRunning = true;
    console.log('Starting arbitrage monitoring...');

    // Сначала загружаем список монет
    await this.updateCoinList();
    
    // Обновляем список монет каждый час
    this.coinListUpdateInterval = setInterval(async () => {
      try {
        console.log('🔄 [ArbitrageService] Обновление списка монет (каждый час)...');
        await this.updateCoinList();
      } catch (error) {
        console.error('❌ [ArbitrageService] Ошибка обновления списка монет:', error);
      }
    }, this.coinListUpdateFrequency);

    // Обновляем только цены каждую 1 секунду для максимально частого обновления в реальном времени
    this.updateInterval = setInterval(async () => {
      try {
        await this.updateArbitrageData();
      } catch (error) {
        console.error('Error updating arbitrage data:', error);
      }
    }, 1000);

    // Initial update
    await this.updateArbitrageData();
  }

  stopMonitoring(): void {
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
      this.updateInterval = null;
    }
    if (this.coinListUpdateInterval) {
      clearInterval(this.coinListUpdateInterval);
      this.coinListUpdateInterval = null;
    }
    this.isRunning = false;
    console.log('Arbitrage monitoring stopped');
  }

  // Новый метод для загрузки списка монет раз в час
  private async updateCoinList(): Promise<void> {
    try {
      console.log('📋 [ArbitrageService] Загрузка полного списка монет с бирж...');
      
      const [bingxData, gateData, mexcData] = await Promise.allSettled([
        this.bingxService.getFuturesTickers(),
        this.gateService.getFuturesTickers(),
        this.mexcService.getFuturesData(),
      ]);

      const bingxCoins = bingxData.status === 'fulfilled' ? bingxData.value : [];
      const gateCoins = gateData.status === 'fulfilled' ? gateData.value : [];
      const mexcCoins = mexcData.status === 'fulfilled' ? mexcData.value : [];

      // Создаем карту всех монет
      this.cachedCoins.clear();
      
      // Добавляем BingX монеты
      bingxCoins.forEach(coin => {
        const symbol = coin.symbol;
        if (!this.cachedCoins.has(symbol)) {
          this.cachedCoins.set(symbol, {
            symbol,
            bingx: true,
            gate: false,
            mexc: false,
            bingxData: null,
            gateData: null,
            mexcData: null,
          });
        }
        const cached = this.cachedCoins.get(symbol);
        cached.bingx = true;
      });

      // Добавляем Gate монеты
      gateCoins.forEach(coin => {
        const symbol = coin.contract;
        if (!this.cachedCoins.has(symbol)) {
          this.cachedCoins.set(symbol, {
            symbol,
            bingx: false,
            gate: true,
            mexc: false,
            bingxData: null,
            gateData: null,
            mexcData: null,
          });
        }
        const cached = this.cachedCoins.get(symbol);
        cached.gate = true;
      });

      this.lastCoinListUpdate = Date.now();
      // Добавляем MEXC монеты
      mexcCoins.forEach(coin => {
        const symbol = coin.symbol;
        if (!this.cachedCoins.has(symbol)) {
          this.cachedCoins.set(symbol, {
            symbol,
            bingx: false,
            gate: false,
            mexc: true,
            bingxData: null,
            gateData: null,
            mexcData: null,
          });
        }
        const cached = this.cachedCoins.get(symbol);
        cached.mexc = true;
      });

      console.log(`✅ [ArbitrageService] Загружено ${this.cachedCoins.size} уникальных монет (BingX: ${bingxCoins.length}, Gate: ${gateCoins.length}, MEXC: ${mexcCoins.length})`);
      
    } catch (error) {
      console.error('❌ [ArbitrageService] Ошибка загрузки списка монет:', error);
    }
  }

  private async updateArbitrageData(): Promise<void> {
    const startTime = Date.now();
    this.updateCount++;

    try {
      console.log(`\n🚀 [ArbitrageService] Начало обновления данных...`);
      
      // Если кэш монет пустой или устарел, обновляем его
      if (this.cachedCoins.size === 0 || Date.now() - this.lastCoinListUpdate > this.coinListUpdateFrequency) {
        await this.updateCoinList();
      }

      // Теперь загружаем только актуальные цены для кэшированных монет
      const [bingxData, gateData, mexcData] = await Promise.allSettled([
        this.bingxService.getFuturesTickers(),
        this.gateService.getFuturesTickers(),
        this.mexcService.getFuturesData(),
      ]);

      console.log(`📈 [ArbitrageService] Результаты запросов:`, {
        bingx: bingxData.status,
        bingxLength: bingxData.status === 'fulfilled' ? bingxData.value.length : 0,
        gate: gateData.status,  
        gateLength: gateData.status === 'fulfilled' ? gateData.value.length : 0,
        mexc: mexcData.status,
        mexcLength: mexcData.status === 'fulfilled' ? mexcData.value.length : 0
      });

      // Update API status
      await this.updateApiStatus('bingx', bingxData.status === 'fulfilled');
      await this.updateApiStatus('gate', gateData.status === 'fulfilled');
      await this.updateApiStatus('mexc', mexcData.status === 'fulfilled');

      if (bingxData.status === 'fulfilled' && gateData.status === 'fulfilled') {
        console.log(`🔄 [ArbitrageService] Расчет арбитража...`);
        const mexcDataValue = mexcData.status === 'fulfilled' ? mexcData.value : [];
        const arbitrageOpportunities = this.calculateArbitrageWith3Exchanges(bingxData.value, gateData.value, mexcDataValue);
        console.log(`💰 [ArbitrageService] Найдено ${arbitrageOpportunities.length} арбитражных возможностей`);
        
        if (arbitrageOpportunities.length > 0) {
          const topArbitrage = arbitrageOpportunities.sort((a, b) => parseFloat(b.arbitragePercentage) - parseFloat(a.arbitragePercentage))[0];
          console.log(`🎯 [ArbitrageService] Лучший арбитраж:`, {
            symbol: topArbitrage.symbol,
            percentage: topArbitrage.arbitragePercentage,
            bingxPrice: topArbitrage.bingxPrice,
            gatePrice: topArbitrage.gatePrice,
            mexcPrice: topArbitrage.mexcPrice,
            bestExchanges: `${topArbitrage.bestExchange1} vs ${topArbitrage.bestExchange2}`
          });
        }
        
        await storage.updateArbitrageData(arbitrageOpportunities);
        
        // Сохраняем исторические данные каждую итерацию (каждые 2 секунды) для максимальной детализации графика
        await this.storeHistoricalDataLimited(arbitrageOpportunities);
        
        // Очистка старых данных каждые 10 итераций чтобы не перегружать базу
        if (this.updateCount % 10 === 0) {
          await this.cleanupOldHistoricalData();
        }
        
        // Broadcast to WebSocket clients
        try {
          const wsServer = (globalThis as any).wsServer;
          console.log(`🔍 [ArbitrageService] wsServer существует: ${!!wsServer}, найдено арбитражей: ${arbitrageOpportunities.length}`);
          
          if (wsServer && arbitrageOpportunities.length > 0) {
            const opportunities = await storage.getArbitrageOpportunities();
            console.log(`📤 [ArbitrageService] Загружено из БД для отправки: ${opportunities.length} возможностей`);
            wsServer.broadcast(opportunities);
          } else {
            console.log(`⚠️ [ArbitrageService] НЕ отправляем данные: wsServer=${!!wsServer}, арбитражей=${arbitrageOpportunities.length}`);
          }
        } catch (error) {
          console.error('WebSocket broadcast error:', error);
        }
      } else {
        if (bingxData.status === 'rejected') {
          console.error(`❌ [ArbitrageService] BingX ошибка:`, bingxData.reason);
        }
        if (gateData.status === 'rejected') {
          console.error(`❌ [ArbitrageService] Gate.io ошибка:`, gateData.reason);
        }
      }

    } catch (error) {
      console.error(`❌ [ArbitrageService] Критическая ошибка:`, error);
    }

    const requestTime = (Date.now() - startTime) / 1000;
    console.log(`✅ [ArbitrageService] Обновление завершено за ${requestTime}s`);
  }

  private async updateApiStatus(exchange: string, isSuccess: boolean): Promise<void> {
    const status: InsertApiStatus = {
      exchange,
      status: isSuccess ? 'online' : 'offline',
      requestsPerSecond: '1.0', // 1 request per second as string
    };

    await storage.updateApiStatus(exchange, status);
  }

  private calculateArbitrage(bingxData: BingXFuturesData[], gateData: GateFuturesData[]): InsertArbitrageData[] {
    const arbitrageData: InsertArbitrageData[] = [];

    console.log('[Calculate] Starting arbitrage calculation');
    console.log(`[Calculate] BingX: ${bingxData.length} pairs, Gate.io: ${gateData.length} pairs`);

    // Convert BingX data to a map for quick lookup
    const bingxMap = new Map();
    console.log('[Calculate] Normalizing BingX symbols...');
    
    bingxData.forEach((item, index) => {
      const normalized = this.normalizeSymbol(item.symbol);
      bingxMap.set(normalized, item);
      if (index < 10) {
        console.log(`[BingX-${index}] ${item.symbol} -> ${normalized}`);
      }
    });
    
    console.log(`[Calculate] BingX map created with ${bingxMap.size} elements`);

    let matches = 0;
    let processed = 0;

    // Calculate arbitrage for each Gate.io symbol
    gateData.forEach((gateItem, index) => {
      const normalizedSymbol = this.normalizeSymbol(gateItem.contract);
      if (index < 10) {
        console.log(`[Gate-${index}] ${gateItem.contract} -> ${normalizedSymbol}`);
      }
      
      const bingxItem = bingxMap.get(normalizedSymbol);

      if (bingxItem) {
        matches++;
        const bingxPrice = parseFloat(bingxItem.lastPrice);
        const gatePrice = parseFloat(gateItem.last);
        
        if (matches <= 10) {
          console.log(`[Match-${matches}] ${normalizedSymbol}: BingX=${bingxPrice}, Gate=${gatePrice}`);
        }
        
        if (bingxPrice > 0 && gatePrice > 0) {
          // Calculate arbitrage percentage: absolute difference in prices
          const rawPercentage = ((gatePrice - bingxPrice) / bingxPrice) * 100;
          const arbitragePercentage = Math.abs(rawPercentage); // Только абсолютное значение без знаков
          
          // Use volume from Gate.io (usually more reliable)
          const volume24h = parseFloat(gateItem.volume_24h_usd || gateItem.volume_24h || '0');

          // Определяем лучшие биржи на основе цен
          const bestExchange1 = bingxPrice > gatePrice ? 'bingx' : 'gate';
          const bestExchange2 = bingxPrice > gatePrice ? 'gate' : 'bingx';

          arbitrageData.push({
            symbol: normalizedSymbol,
            bingxPrice: bingxPrice.toString(),
            gatePrice: gatePrice.toString(),
            arbitragePercentage: arbitragePercentage.toFixed(4),
            bestExchange1: bestExchange1,
            bestExchange2: bestExchange2,
            volume24h: volume24h.toString(),
          });
          
          processed++;
          
          if (arbitragePercentage > 0.1) {
            console.log(`[Arbitrage] ${normalizedSymbol}: ${arbitragePercentage.toFixed(2)}% (BingX: $${bingxPrice}, Gate: $${gatePrice})`);
          }
        }
      }
    });

    console.log('[Calculate] Results:', {
      totalBingx: bingxData.length,
      totalGate: gateData.length,  
      matches: matches,
      processed: processed,
      opportunities: arbitrageData.length
    });

    return arbitrageData;
  }

  private calculateArbitrageWith3Exchanges(
    bingxData: BingXFuturesData[], 
    gateData: GateFuturesData[], 
    mexcData: MexcFuturesData[]
  ): InsertArbitrageData[] {
    const arbitrageData: InsertArbitrageData[] = [];

    console.log('[Calculate3Exchange] Starting 3-exchange arbitrage calculation');
    console.log(`[Calculate3Exchange] BingX: ${bingxData.length}, Gate.io: ${gateData.length}, MEXC: ${mexcData.length} pairs`);

    // Create maps for quick lookup
    const bingxMap = new Map<string, BingXFuturesData>();
    const gateMap = new Map<string, GateFuturesData>();
    const mexcMap = new Map<string, MexcFuturesData>();

    // Populate BingX map
    bingxData.forEach((item, index) => {
      const normalized = this.normalizeSymbol(item.symbol);
      bingxMap.set(normalized, item);
      if (index < 5) {
        console.log(`[BingX-${index}] ${item.symbol} -> ${normalized}`);
      }
    });

    // Populate Gate.io map
    gateData.forEach((item, index) => {
      const normalized = this.normalizeSymbol(item.contract);
      gateMap.set(normalized, item);
      if (index < 5) {
        console.log(`[Gate-${index}] ${item.contract} -> ${normalized}`);
      }
    });

    // Populate MEXC map
    mexcData.forEach((item, index) => {
      const normalized = this.normalizeSymbol(item.symbol);
      mexcMap.set(normalized, item);
      if (index < 5) {
        console.log(`[MEXC-${index}] ${item.symbol} -> ${normalized}`);
      }
    });

    console.log(`[Calculate3Exchange] Maps created - BingX: ${bingxMap.size}, Gate: ${gateMap.size}, MEXC: ${mexcMap.size}`);

    // Get all unique symbols
    const allSymbols = new Set<string>([
      ...bingxMap.keys(),
      ...gateMap.keys(), 
      ...mexcMap.keys()
    ]);

    let processed = 0;
    let matches3 = 0;
    let matches2 = 0;

    // Process each symbol
    allSymbols.forEach(symbol => {
      const bingxItem = bingxMap.get(symbol);
      const gateItem = gateMap.get(symbol);
      const mexcItem = mexcMap.get(symbol);

      // Count available exchanges
      const availableExchanges = [];
      const prices: { [key: string]: number } = {};

      if (bingxItem) {
        const price = parseFloat(bingxItem.lastPrice);
        if (price > 0) {
          availableExchanges.push('bingx');
          prices.bingx = price;
        }
      }

      if (gateItem) {
        const price = parseFloat(gateItem.last);
        if (price > 0) {
          availableExchanges.push('gate');
          prices.gate = price;
        }
      }

      if (mexcItem) {
        const price = parseFloat(mexcItem.lastPrice);
        if (price > 0) {
          availableExchanges.push('mexc');
          prices.mexc = price;
        }
      }

      // We need at least 2 exchanges for arbitrage
      if (availableExchanges.length >= 2) {
        processed++;
        
        if (availableExchanges.length === 3) {
          matches3++;
          if (matches3 <= 5) {
            console.log(`[3Exchange-${matches3}] ${symbol}: BingX=${prices.bingx || 'N/A'}, Gate=${prices.gate || 'N/A'}, MEXC=${prices.mexc || 'N/A'}`);
          }
        } else {
          matches2++;
        }

        // Find best 2 exchanges with maximum spread
        let maxSpread = 0;
        let bestExchange1 = '';
        let bestExchange2 = '';
        let arbitragePercentage = 0;

        // Compare all exchange pairs
        for (let i = 0; i < availableExchanges.length; i++) {
          for (let j = i + 1; j < availableExchanges.length; j++) {
            const exchange1 = availableExchanges[i];
            const exchange2 = availableExchanges[j];
            const price1 = prices[exchange1];
            const price2 = prices[exchange2];
            
            // Skip if any price is 0 or too small (prevents overflow)
            if (price1 <= 0.000001 || price2 <= 0.000001) {
              continue;
            }
            
            const spread = Math.abs(price1 - price2);
            const percentage = Math.abs(((price1 - price2) / Math.min(price1, price2)) * 100);
            
            // Skip unrealistic arbitrage (likely data error) - max 100%
            if (percentage > 100) {
              console.log(`⚠️ [ArbitrageService] Пропуск экстремального арбитража ${symbol}: ${percentage.toFixed(2)}% (${exchange1}: ${price1}, ${exchange2}: ${price2})`);
              continue;
            }
            
            if (spread > maxSpread) {
              maxSpread = spread;
              arbitragePercentage = percentage;
              // Always put higher price first (sell high, buy low)
              if (price1 > price2) {
                bestExchange1 = exchange1;
                bestExchange2 = exchange2;
              } else {
                bestExchange1 = exchange2;
                bestExchange2 = exchange1;
              }
            }
          }
        }

        // Get volume (prefer Gate.io if available)
        const volume24h = gateItem ? parseFloat(gateItem.volume_24h_usd || gateItem.volume_24h || '0') : 
                         bingxItem ? parseFloat(bingxItem.quoteVolume || '0') :
                         mexcItem ? parseFloat(mexcItem.volume24h || '0') : 0;

        // Only create opportunity if we found valid arbitrage
        if (arbitragePercentage > 0 && bestExchange1 && bestExchange2) {
          // Ensure values are within database limits
          const safeBingxPrice = Math.min(prices.bingx || 0, 999999999999); // Max for precision 20,8
          const safeGatePrice = Math.min(prices.gate || 0, 999999999999);
          const safeMexcPrice = prices.mexc ? Math.min(prices.mexc, 999999999999) : null;
          const safeArbitragePercentage = Math.min(arbitragePercentage, 999999.9999); // Max for precision 10,4
          const safeVolume = Math.min(volume24h, 999999999999999999); // Max for precision 20,2
          
          const opportunity: InsertArbitrageData = {
            symbol: symbol,
            bingxPrice: safeBingxPrice.toString(),
            gatePrice: safeGatePrice.toString(),
            mexcPrice: safeMexcPrice ? safeMexcPrice.toString() : null,
            arbitragePercentage: safeArbitragePercentage.toFixed(4),
            bestExchange1: bestExchange1,
            bestExchange2: bestExchange2,
            volume24h: safeVolume.toString(),
          };

          arbitrageData.push(opportunity);
        }
        
        if (arbitragePercentage > 0.1) {
          console.log(`[3ExArbitrage] ${symbol}: ${arbitragePercentage.toFixed(2)}% (${bestExchange1.toUpperCase()}: $${prices[bestExchange1]}, ${bestExchange2.toUpperCase()}: $${prices[bestExchange2]})`);
        }
      }
    });

    console.log('[Calculate3Exchange] Results:', {
      totalSymbols: allSymbols.size,
      processed: processed,
      matches3Exchange: matches3,
      matches2Exchange: matches2,
      opportunities: arbitrageData.length
    });

    return arbitrageData;
  }

  private normalizeSymbol(symbol: string): string {
    let normalized = symbol
      .replace(/_USD$/, '_USDT')
      .replace(/-USD$/, '_USDT')  
      .replace(/PERP$/, '')
      .replace(/SWAP$/, '')
      .replace(/-/g, '_')
      .toUpperCase();

    return normalized;
  }

  isMonitoringActive(): boolean {
    return this.isRunning;
  }

  async getSystemHealth(): Promise<{ 
    bingx: boolean; 
    gate: boolean; 
    bingxCoins?: number;
    gateCoins?: number; 
    bingxPing?: number;
    gatePing?: number;
  }> {
    const startTime = Date.now();
    
    try {
      // Тест скорости ответа BingX
      const bingxStart = Date.now();
      const bingxData = await this.bingxService.getFuturesTickers();
      const bingxPing = Date.now() - bingxStart;
      
      // Тест скорости ответа Gate.io
      const gateStart = Date.now();
      const gateData = await this.gateService.getFuturesTickers();
      const gatePing = Date.now() - gateStart;
      
      return {
        bingx: this.bingxService.isHealthy(),
        gate: this.gateService.isHealthy(),
        bingxCoins: bingxData.length,
        gateCoins: gateData.length,
        bingxPing: bingxPing,
        gatePing: gatePing,
      };
    } catch (error) {
      console.error('[Health] Error getting system health:', error);
      return {
        bingx: this.bingxService.isHealthy(),
        gate: this.gateService.isHealthy(),
        bingxCoins: 0,
        gateCoins: 0,
        bingxPing: 9999,
        gatePing: 9999,
      };
    }
  }

  // Сохраняем ограниченные исторические данные для графиков (все монеты с арбитражем > 0.05%)
  private async storeHistoricalDataLimited(arbitrageOpportunities: InsertArbitrageData[]): Promise<void> {
    try {
      // Берем все монеты с арбитражем выше 0.05% для полного покрытия графиков
      const significantOpportunities = arbitrageOpportunities
        .filter(opp => parseFloat(opp.arbitragePercentage) > 0.05)
        .sort((a, b) => parseFloat(b.arbitragePercentage) - parseFloat(a.arbitragePercentage));

      const priceHistory: InsertPriceHistory[] = [];

      // Создаём исторические записи для всех значимых монет
      for (const opportunity of significantOpportunities) {
        priceHistory.push({
          symbol: opportunity.symbol,
          exchange: 'bingx',
          price: opportunity.bingxPrice,
          volume24h: opportunity.volume24h
        });

        priceHistory.push({
          symbol: opportunity.symbol,
          exchange: 'gate',
          price: opportunity.gatePrice,
          volume24h: opportunity.volume24h
        });

        // Добавляем MEXC данные если есть цена
        if (opportunity.mexcPrice && opportunity.mexcPrice !== 'null' && parseFloat(opportunity.mexcPrice) > 0) {
          priceHistory.push({
            symbol: opportunity.symbol,
            exchange: 'mexc',
            price: opportunity.mexcPrice,
            volume24h: opportunity.volume24h
          });
        }
      }

      // Сохраняем только цены для графиков
      if (priceHistory.length > 0) {
        await storage.savePriceHistory(priceHistory);
        console.log(`📊 [ArbitrageService] Сохранены исторические данные: ${priceHistory.length} цен для ${significantOpportunities.length} монет (арбитраж > 0.05%)`);
      }
    } catch (error) {
      console.error('❌ [ArbitrageService] Ошибка сохранения ограниченных исторических данных:', error);
    }
  }

  // Удаляем старые данные (старше 1 часа) для предотвращения переполнения базы
  private async cleanupOldHistoricalData(): Promise<void> {
    try {
      await storage.cleanupOldPriceHistory(1); // Удаляем данные старше 1 часа
      console.log('🧹 [ArbitrageService] Очистка старых исторических данных завершена');
    } catch (error) {
      console.error('❌ [ArbitrageService] Ошибка очистки старых данных:', error);
    }
  }

  private async storeHistoricalData(arbitrageOpportunities: InsertArbitrageData[]): Promise<void> {
    try {
      const timestamp = new Date();
      const priceHistory: InsertPriceHistory[] = [];
      const arbitrageHistory: InsertArbitrageHistory[] = [];

      // Создаём исторические записи для каждой возможности арбитража
      for (const opportunity of arbitrageOpportunities) {
        // Записи цен BingX и Gate.io
        priceHistory.push({
          symbol: opportunity.symbol,
          exchange: 'bingx',
          price: opportunity.bingxPrice,
          volume24h: opportunity.volume24h
        });

        priceHistory.push({
          symbol: opportunity.symbol,
          exchange: 'gate',
          price: opportunity.gatePrice,
          volume24h: opportunity.volume24h
        });

        // Добавляем MEXC данные если есть цена
        if (opportunity.mexcPrice && opportunity.mexcPrice !== 'null' && parseFloat(opportunity.mexcPrice) > 0) {
          priceHistory.push({
            symbol: opportunity.symbol,
            exchange: 'mexc',
            price: opportunity.mexcPrice,
            volume24h: opportunity.volume24h
          });
        }

        // Запись истории арбитража
        arbitrageHistory.push({
          symbol: opportunity.symbol,
          bingxPrice: opportunity.bingxPrice,
          gatePrice: opportunity.gatePrice,
          arbitragePercentage: opportunity.arbitragePercentage,
          volume24h: opportunity.volume24h
        });
      }

      // Сохраняем исторические данные в базу
      if (priceHistory.length > 0) {
        await storage.savePriceHistory(priceHistory);
      }
      
      if (arbitrageHistory.length > 0) {
        await storage.saveArbitrageHistory(arbitrageHistory);
      }

      console.log(`📊 [ArbitrageService] Сохранены исторические данные: ${priceHistory.length} цен, ${arbitrageHistory.length} арбитражей`);
    } catch (error) {
      console.error('❌ [ArbitrageService] Ошибка сохранения исторических данных:', error);
    }
  }
}

export const arbitrageService = new ArbitrageService();
