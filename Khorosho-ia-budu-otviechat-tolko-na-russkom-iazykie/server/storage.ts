import { 
  type ArbitrageData, 
  type InsertArbitrageData,
  type ApiStatus,
  type InsertApiStatus,
  type ApiKeys,
  type InsertApiKeys,
  type Balance,
  type InsertBalances,
  type ArbitrageOpportunity,
  type ArbitrageStats,
  type ConnectionStatus,
  type PriceHistory,
  type InsertPriceHistory,
  type ArbitrageHistoryData,
  type InsertArbitrageHistory,
  type PriceChartData,
  type HistoricalStats
} from "@shared/schema";
import { randomUUID } from "crypto";
import { db } from "./db";
import { eq, sql, lt } from "drizzle-orm";
import { 
  apiKeys as apiKeysTable, 
  arbitrageData as arbitrageDataTable, 
  apiStatus as apiStatusTable,
  balances as balancesTable,
  priceHistory as priceHistoryTable,
  arbitrageHistory as arbitrageHistoryTable
} from "@shared/schema";

export interface IStorage {
  // Arbitrage data methods
  getArbitrageData(): Promise<ArbitrageData[]>;
  updateArbitrageData(data: InsertArbitrageData[]): Promise<void>;
  getArbitrageOpportunities(): Promise<ArbitrageOpportunity[]>;
  
  // API status methods
  updateApiStatus(exchange: string, status: InsertApiStatus): Promise<void>;
  getApiStatuses(): Promise<ApiStatus[]>;
  
  // API keys methods
  getApiKeys(): Promise<ApiKeys[]>;
  saveApiKey(apiKey: InsertApiKeys): Promise<ApiKeys>;
  deleteApiKey(id: string): Promise<void>;
  toggleApiKeyStatus(id: string): Promise<ApiKeys>;

  // Balance methods
  getAllBalances(): Promise<Balance[]>;
  updateBalance(balance: InsertBalances): Promise<void>;
  getTotalBalanceInUSDT(): Promise<string>;
  
  // Statistics methods
  getArbitrageStats(): Promise<ArbitrageStats>;
  getConnectionStatus(): Promise<ConnectionStatus>;
  
  // Historical data methods
  savePriceHistory(data: InsertPriceHistory[]): Promise<void>;
  saveArbitrageHistory(data: InsertArbitrageHistory[]): Promise<void>;
  cleanupOldPriceHistory(olderThanHours: number): Promise<void>;
  getPriceChartData(symbol: string, hours?: number): Promise<PriceChartData>;
  getHistoricalStats(symbol: string, hours?: number): Promise<HistoricalStats>;
  getTopArbitrageHistory(limit?: number, hours?: number): Promise<ArbitrageHistoryData[]>;
  getPriceDeviationChart(symbol: string): Promise<{
    symbol: string;
    data: {
      timestamp: string;
      bingxDeviation: number | null;
      gateDeviation: number | null;
      mexcDeviation: number | null;
      bingxPrice: number | null;
      gatePrice: number | null;
      mexcPrice: number | null;
      averagePrice: number;
      arbitragePercentage: number;
    }[];
  }>;
}

export class MemStorage implements IStorage {
  private arbitrageData: Map<string, ArbitrageData>;
  private apiStatuses: Map<string, ApiStatus>;
  private apiKeys: Map<string, ApiKeys>;

  constructor() {
    this.arbitrageData = new Map();
    this.apiStatuses = new Map();
    this.apiKeys = new Map();
  }

  async getArbitrageData(): Promise<ArbitrageData[]> {
    return Array.from(this.arbitrageData.values());
  }

  async updateArbitrageData(data: InsertArbitrageData[]): Promise<void> {
    data.forEach(item => {
      const id = randomUUID();
      const arbitrageItem: ArbitrageData = {
        ...item,
        id,
        mexcPrice: item.mexcPrice || null,
        lastUpdated: new Date(),
      };
      this.arbitrageData.set(item.symbol, arbitrageItem);
    });
  }

  async getArbitrageOpportunities(): Promise<ArbitrageOpportunity[]> {
    const data = Array.from(this.arbitrageData.values());
    return data.map(item => ({
      symbol: item.symbol,
      bingxPrice: parseFloat(item.bingxPrice),
      gatePrice: parseFloat(item.gatePrice),
      mexcPrice: item.mexcPrice ? parseFloat(item.mexcPrice) : undefined,
      arbitragePercentage: parseFloat(item.arbitragePercentage),
      volume24h: parseFloat(item.volume24h),
      lastUpdated: item.lastUpdated?.toISOString() || new Date().toISOString(),
      isProfit: parseFloat(item.arbitragePercentage) > 0,
      bestExchange1: item.bestExchange1 || undefined,
      bestExchange2: item.bestExchange2 || undefined,
    }));
  }

  async updateApiStatus(exchange: string, status: InsertApiStatus): Promise<void> {
    const id = randomUUID();
    const apiStatus: ApiStatus = {
      id,
      exchange,
      status: status.status,
      requestsPerSecond: status.requestsPerSecond || null,
      lastPing: new Date(),
    };
    this.apiStatuses.set(exchange, apiStatus);
  }

  async getApiStatuses(): Promise<ApiStatus[]> {
    return Array.from(this.apiStatuses.values());
  }

  async getArbitrageStats(): Promise<ArbitrageStats> {
    const opportunities = await this.getArbitrageOpportunities();
    const activeOpportunities = opportunities.filter(op => op.isProfit && op.arbitragePercentage > 1).length;
    
    const totalDifference = opportunities.reduce((sum, op) => sum + Math.abs(op.arbitragePercentage), 0);
    const avgDifference = opportunities.length > 0 ? totalDifference / opportunities.length : 0;
    
    const totalVolume = opportunities.reduce((sum, op) => sum + op.volume24h, 0);
    
    const maxArbitrage = opportunities.reduce((max, op) => 
      op.arbitragePercentage > max.arbitragePercentage ? op : max, 
      { arbitragePercentage: 0, symbol: '', bingxPrice: 0, gatePrice: 0 } as any
    );

    const bingxStatus = this.apiStatuses.get('bingx');
    const gateStatus = this.apiStatuses.get('gate');
    const avgRequestsPerSec = ((parseFloat(bingxStatus?.requestsPerSecond || '0') + parseFloat(gateStatus?.requestsPerSecond || '0')) / 2);

    return {
      activeOpportunities,
      avgDifference: Math.round(avgDifference * 100) / 100,
      volume24h: this.formatVolume(totalVolume),
      apiRequestsPerSec: Math.round(avgRequestsPerSec * 10) / 10,
      maxArbitrage: {
        symbol: maxArbitrage.symbol,
        percentage: Math.round(maxArbitrage.arbitragePercentage * 100) / 100,
        bingxPrice: maxArbitrage.bingxPrice,
        gatePrice: maxArbitrage.gatePrice,
      },
    };
  }

  async getConnectionStatus(): Promise<ConnectionStatus> {
    const bingxStatus = this.apiStatuses.get('bingx');
    const gateStatus = this.apiStatuses.get('gate');
    
    const now = new Date();
    const fiveSecondsAgo = new Date(now.getTime() - 5000);

    return {
      bingx: bingxStatus ? (bingxStatus.lastPing || new Date()) > fiveSecondsAgo : false,
      gate: gateStatus ? (gateStatus.lastPing || new Date()) > fiveSecondsAgo : false,
      lastUpdate: new Date().toISOString(),
    };
  }

  // API Keys methods
  async getApiKeys(): Promise<ApiKeys[]> {
    return Array.from(this.apiKeys.values());
  }

  async saveApiKey(apiKey: InsertApiKeys): Promise<ApiKeys> {
    // Check if key already exists for this exchange
    const existingKey = Array.from(this.apiKeys.values()).find(
      key => key.exchange === apiKey.exchange
    );

    let id: string;
    if (existingKey) {
      // Update existing key
      id = existingKey.id;
    } else {
      // Create new key
      id = randomUUID();
    }

    const newApiKey: ApiKeys = {
      id,
      exchange: apiKey.exchange,
      apiKey: apiKey.apiKey,
      secretKey: apiKey.secretKey,
      isActive: apiKey.isActive || "true",
      createdAt: existingKey?.createdAt || new Date(),
      updatedAt: new Date(),
    };

    this.apiKeys.set(id, newApiKey);
    return newApiKey;
  }

  async deleteApiKey(id: string): Promise<void> {
    this.apiKeys.delete(id);
  }

  async toggleApiKeyStatus(id: string): Promise<ApiKeys> {
    const apiKey = this.apiKeys.get(id);
    if (!apiKey) {
      throw new Error("API key not found");
    }

    const updatedKey: ApiKeys = {
      ...apiKey,
      isActive: apiKey.isActive === "true" ? "false" : "true",
      updatedAt: new Date(),
    };

    this.apiKeys.set(id, updatedKey);
    return updatedKey;
  }

  // Historical data methods - MemStorage implementation (простая заглушка)
  async savePriceHistory(_data: InsertPriceHistory[]): Promise<void> {
    // In-memory storage doesn't persist historical data
    console.log('📊 [MemStorage] История цен сохранена (временно)');
  }

  async saveArbitrageHistory(_data: InsertArbitrageHistory[]): Promise<void> {
    // In-memory storage doesn't persist historical data
    console.log('📊 [MemStorage] История арбитража сохранена (временно)');
  }

  async cleanupOldPriceHistory(_olderThanHours: number): Promise<void> {
    // In-memory storage doesn't persist historical data, no cleanup needed
    console.log('🧹 [MemStorage] Очистка не требуется (данные в памяти)');
  }

  async getPriceChartData(symbol: string, _hours = 24): Promise<PriceChartData> {
    // Return empty data for in-memory storage
    return {
      symbol,
      data: []
    };
  }

  async getHistoricalStats(symbol: string, _hours = 24): Promise<HistoricalStats> {
    // Return empty stats for in-memory storage
    return {
      symbol,
      avgArbitragePercentage: 0,
      maxArbitragePercentage: 0,
      minArbitragePercentage: 0,
      totalDataPoints: 0,
      timeRange: `${_hours}h`
    };
  }

  async getTopArbitrageHistory(_limit = 10, _hours = 24): Promise<ArbitrageHistoryData[]> {
    // Return empty data for in-memory storage
    return [];
  }

  async getPriceDeviationChart(symbol: string): Promise<{
    symbol: string;
    data: {
      timestamp: string;
      bingxDeviation: number | null;
      gateDeviation: number | null;
      mexcDeviation: number | null;
      bingxPrice: number | null;
      gatePrice: number | null;
      mexcPrice: number | null;
      averagePrice: number;
      arbitragePercentage: number;
    }[];
  }> {
    // Return empty data for in-memory storage
    return {
      symbol,
      data: []
    };
  }

  // Balance methods - заглушки для in-memory storage
  async getAllBalances(): Promise<Balance[]> {
    return [];
  }

  async updateBalance(_balance: InsertBalances): Promise<void> {
    // Заглушка для in-memory storage
  }

  async getTotalBalanceInUSDT(): Promise<string> {
    return "0";
  }

  private formatVolume(volume: number): string {
    if (volume >= 1e9) {
      return `$${(volume / 1e9).toFixed(1)}B`;
    } else if (volume >= 1e6) {
      return `$${(volume / 1e6).toFixed(1)}M`;
    } else if (volume >= 1e3) {
      return `$${(volume / 1e3).toFixed(1)}K`;
    }
    return `$${volume.toFixed(0)}`;
  }
}

// Database Storage implementation

export class DatabaseStorage implements IStorage {
  // Arbitrage data methods
  async getArbitrageData(): Promise<ArbitrageData[]> {
    const data = await db.select().from(arbitrageDataTable);
    
    // Debug mexc_price reading
    const xUsdtRows = data.filter(r => r.symbol === 'X_USDT');
    if (xUsdtRows.length > 0) {
      console.log(`📊 [DatabaseStorage-DEBUG] X_USDT mexcPrice из базы: ${xUsdtRows[0].mexcPrice}`);
    }
    
    return data.map(item => ({
      ...item,
      lastUpdated: item.lastUpdated || new Date(),
    }));
  }

  private cachedArbitrageData: ArbitrageOpportunity[] = [];
  private lastCacheUpdate: Date = new Date(0);
  private readonly CACHE_TTL = 500; // 500ms cache

  async updateArbitrageData(data: InsertArbitrageData[]): Promise<void> {
    if (data.length === 0) return;
    
    // Update database asynchronously (don't wait)
    setImmediate(async () => {
      try {
        await db.delete(arbitrageDataTable);
        await db.insert(arbitrageDataTable).values(data);
      } catch (error) {
        console.error('Database update error:', error);
      }
    });
  }

  async getArbitrageOpportunities(): Promise<ArbitrageOpportunity[]> {
    // Всегда читаем свежие данные из базы для WebSocket
    try {
      const data = await this.getArbitrageData();
      const opportunities = data.map(item => ({
        symbol: item.symbol,
        bingxPrice: parseFloat(item.bingxPrice),
        gatePrice: parseFloat(item.gatePrice),
        mexcPrice: item.mexcPrice ? parseFloat(item.mexcPrice) : undefined,
        arbitragePercentage: parseFloat(item.arbitragePercentage),
        volume24h: parseFloat(item.volume24h),
        lastUpdated: item.lastUpdated?.toISOString() || new Date().toISOString(),
        isProfit: parseFloat(item.arbitragePercentage) > 0,
        bestExchange1: item.bestExchange1 || undefined,
        bestExchange2: item.bestExchange2 || undefined,
      }));
      
      return opportunities;
    } catch (error) {
      console.error('Database read error:', error);
      return [];
    }
  }

  // API status methods
  async updateApiStatus(exchange: string, status: InsertApiStatus): Promise<void> {
    const existing = await db.select().from(apiStatusTable).where(eq(apiStatusTable.exchange, exchange));
    
    if (existing.length > 0) {
      await db.update(apiStatusTable)
        .set({ ...status, lastPing: new Date() })
        .where(eq(apiStatusTable.exchange, exchange));
    } else {
      await db.insert(apiStatusTable).values({
        ...status,
        exchange,
        lastPing: new Date(),
      });
    }
  }

  async getApiStatuses(): Promise<ApiStatus[]> {
    return await db.select().from(apiStatusTable);
  }

  // API keys methods
  async getApiKeys(): Promise<ApiKeys[]> {
    return await db.select().from(apiKeysTable);
  }

  async saveApiKey(apiKey: InsertApiKeys): Promise<ApiKeys> {
    // Check if key already exists for this exchange
    const existing = await db.select().from(apiKeysTable).where(eq(apiKeysTable.exchange, apiKey.exchange));

    if (existing.length > 0) {
      // Update existing key
      const [updatedKey] = await db.update(apiKeysTable)
        .set({
          ...apiKey,
          updatedAt: new Date(),
        })
        .where(eq(apiKeysTable.exchange, apiKey.exchange))
        .returning();
      return updatedKey;
    } else {
      // Create new key
      const [newApiKey] = await db.insert(apiKeysTable)
        .values({
          ...apiKey,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .returning();
      return newApiKey;
    }
  }

  async deleteApiKey(id: string): Promise<void> {
    await db.delete(apiKeysTable).where(eq(apiKeysTable.id, id));
  }

  async toggleApiKeyStatus(id: string): Promise<ApiKeys> {
    const [apiKey] = await db.select().from(apiKeysTable).where(eq(apiKeysTable.id, id));
    if (!apiKey) {
      throw new Error("API key not found");
    }

    const [updatedKey] = await db.update(apiKeysTable)
      .set({
        isActive: apiKey.isActive === "true" ? "false" : "true",
        updatedAt: new Date(),
      })
      .where(eq(apiKeysTable.id, id))
      .returning();
    
    return updatedKey;
  }

  // Statistics methods (same as MemStorage for now)
  async getArbitrageStats(): Promise<ArbitrageStats> {
    const opportunities = await this.getArbitrageOpportunities();
    
    const activeOpportunities = opportunities.filter(opp => opp.arbitragePercentage >= 0.1).length;
    const avgDifference = opportunities.length > 0 
      ? opportunities.reduce((sum, opp) => sum + opp.arbitragePercentage, 0) / opportunities.length 
      : 0;
    
    const totalVolume = opportunities.reduce((sum, opp) => sum + opp.volume24h, 0);
    const maxArbitrage = opportunities.length > 0 
      ? opportunities.reduce((max, opp) => opp.arbitragePercentage > max.arbitragePercentage ? opp : max)
      : { symbol: "", arbitragePercentage: 0, bingxPrice: 0, gatePrice: 0 };

    return {
      activeOpportunities,
      avgDifference: parseFloat(avgDifference.toFixed(4)),
      volume24h: this.formatVolume(totalVolume),
      apiRequestsPerSec: 2,
      maxArbitrage: {
        symbol: maxArbitrage.symbol,
        percentage: maxArbitrage.arbitragePercentage,
        bingxPrice: maxArbitrage.bingxPrice || 0,
        gatePrice: maxArbitrage.gatePrice || 0,
      },
    };
  }

  async getConnectionStatus(): Promise<ConnectionStatus> {
    const statuses = await this.getApiStatuses();
    const bingxStatus = statuses.find(s => s.exchange === 'bingx');
    const gateStatus = statuses.find(s => s.exchange === 'gate');
    
    const now = new Date();
    const fiveSecondsAgo = new Date(now.getTime() - 5000);

    return {
      bingx: bingxStatus ? (bingxStatus.lastPing || new Date()) > fiveSecondsAgo : false,
      gate: gateStatus ? (gateStatus.lastPing || new Date()) > fiveSecondsAgo : false,
      lastUpdate: new Date().toISOString(),
    };
  }

  private formatVolume(volume: number): string {
    if (volume >= 1e9) {
      return `$${(volume / 1e9).toFixed(1)}B`;
    } else if (volume >= 1e6) {
      return `$${(volume / 1e6).toFixed(1)}M`;
    } else if (volume >= 1e3) {
      return `$${(volume / 1e3).toFixed(1)}K`;
    }
    return `$${volume.toFixed(0)}`;
  }

  // Historical data methods - DatabaseStorage implementation
  async savePriceHistory(data: InsertPriceHistory[]): Promise<void> {
    if (data.length === 0) return;
    
    try {
      await db.insert(priceHistoryTable).values(data);
      console.log(`📊 [DatabaseStorage] Сохранено ${data.length} исторических цен`);
    } catch (error) {
      console.error('❌ [DatabaseStorage] Ошибка сохранения истории цен:', error);
    }
  }

  async saveArbitrageHistory(data: InsertArbitrageHistory[]): Promise<void> {
    if (data.length === 0) return;
    
    try {
      await db.insert(arbitrageHistoryTable).values(data);
      console.log(`📊 [DatabaseStorage] Сохранено ${data.length} исторических арбитражей`);
    } catch (error) {
      console.error('❌ [DatabaseStorage] Ошибка сохранения истории арбитража:', error);
    }
  }

  async cleanupOldPriceHistory(olderThanHours: number): Promise<void> {
    try {
      const cutoffTime = new Date(Date.now() - olderThanHours * 60 * 60 * 1000);
      
      const result = await db
        .delete(priceHistoryTable)
        .where(lt(priceHistoryTable.timestamp, cutoffTime));
      
      console.log(`🧹 [DatabaseStorage] Удалены исторические данные старше ${olderThanHours}ч`);
    } catch (error) {
      console.error('❌ [DatabaseStorage] Ошибка очистки старых данных:', error);
    }
  }

  async getPriceChartData(symbol: string, hours = 24): Promise<PriceChartData> {
    try {
      const since = new Date(Date.now() - hours * 60 * 60 * 1000);
      
      const [bingxData, gateData] = await Promise.all([
        db.select()
          .from(priceHistoryTable)
          .where(sql`${priceHistoryTable.symbol} = ${symbol} AND ${priceHistoryTable.exchange} = 'bingx' AND ${priceHistoryTable.timestamp} >= ${since}`)
          .orderBy(priceHistoryTable.timestamp),
        db.select()
          .from(priceHistoryTable)
          .where(sql`${priceHistoryTable.symbol} = ${symbol} AND ${priceHistoryTable.exchange} = 'gate' AND ${priceHistoryTable.timestamp} >= ${since}`)
          .orderBy(priceHistoryTable.timestamp)
      ]);

      // Combine data by timestamp
      const combinedData = new Map();
      
      bingxData.forEach(item => {
        const timeKey = new Date(item.timestamp).toISOString();
        if (!combinedData.has(timeKey)) {
          combinedData.set(timeKey, {
            timestamp: timeKey,
            bingxPrice: 0,
            gatePrice: 0,
            arbitragePercentage: 0,
            volume24h: 0
          });
        }
        const entry = combinedData.get(timeKey);
        entry.bingxPrice = parseFloat(item.price);
        entry.volume24h = parseFloat(item.volume24h || '0');
      });

      gateData.forEach(item => {
        const timeKey = new Date(item.timestamp).toISOString();
        if (!combinedData.has(timeKey)) {
          combinedData.set(timeKey, {
            timestamp: timeKey,
            bingxPrice: 0,
            gatePrice: 0,
            arbitragePercentage: 0,
            volume24h: 0
          });
        }
        const entry = combinedData.get(timeKey);
        entry.gatePrice = parseFloat(item.price);
      });

      // Calculate arbitrage percentages
      const chartData = Array.from(combinedData.values())
        .filter(item => item.bingxPrice > 0 && item.gatePrice > 0)
        .map(item => ({
          ...item,
          arbitragePercentage: parseFloat(((item.bingxPrice - item.gatePrice) / item.gatePrice * 100).toFixed(4))
        }))
        .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

      return {
        symbol,
        data: chartData
      };
    } catch (error) {
      console.error('❌ [DatabaseStorage] Ошибка получения данных графика:', error);
      return { symbol, data: [] };
    }
  }

  async getHistoricalStats(symbol: string, hours = 24): Promise<HistoricalStats> {
    try {
      const since = new Date(Date.now() - hours * 60 * 60 * 1000);
      
      const stats = await db.select({
        avg: sql<number>`AVG(${arbitrageHistoryTable.arbitragePercentage})`,
        max: sql<number>`MAX(${arbitrageHistoryTable.arbitragePercentage})`,
        min: sql<number>`MIN(${arbitrageHistoryTable.arbitragePercentage})`,
        count: sql<number>`COUNT(*)`,
      })
        .from(arbitrageHistoryTable)
        .where(sql`${arbitrageHistoryTable.symbol} = ${symbol} AND ${arbitrageHistoryTable.timestamp} >= ${since}`);

      const result = stats[0];
      
      return {
        symbol,
        avgArbitragePercentage: parseFloat(result?.avg?.toString() || '0'),
        maxArbitragePercentage: parseFloat(result?.max?.toString() || '0'),
        minArbitragePercentage: parseFloat(result?.min?.toString() || '0'),
        totalDataPoints: parseInt(result?.count?.toString() || '0'),
        timeRange: `${hours}h`
      };
    } catch (error) {
      console.error('❌ [DatabaseStorage] Ошибка получения статистики:', error);
      return {
        symbol,
        avgArbitragePercentage: 0,
        maxArbitragePercentage: 0,
        minArbitragePercentage: 0,
        totalDataPoints: 0,
        timeRange: `${hours}h`
      };
    }
  }

  async getTopArbitrageHistory(limit = 10, hours = 24): Promise<ArbitrageHistoryData[]> {
    try {
      const since = new Date(Date.now() - hours * 60 * 60 * 1000);
      
      const data = await db.select()
        .from(arbitrageHistoryTable)
        .where(sql`${arbitrageHistoryTable.timestamp} >= ${since}`)
        .orderBy(sql`${arbitrageHistoryTable.arbitragePercentage} DESC`)
        .limit(limit);

      return data;
    } catch (error) {
      console.error('❌ [DatabaseStorage] Ошибка получения топ арбитража:', error);
      return [];
    }
  }

  // Получить данные для графика процентных отклонений (1 час, 2-секундные интервалы)
  async getPriceDeviationChart(symbol: string): Promise<{
    symbol: string;
    data: {
      timestamp: string;
      bingxDeviation: number | null;
      gateDeviation: number | null;
      mexcDeviation: number | null;
      bingxPrice: number | null;
      gatePrice: number | null;
      mexcPrice: number | null;
      averagePrice: number;
      arbitragePercentage: number;
    }[];
  }> {
    try {
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000); // 1 час назад
      
      // Получаем данные цен за последний час
      const priceData = await db.select({
        exchange: priceHistoryTable.exchange,
        price: priceHistoryTable.price,
        timestamp: priceHistoryTable.timestamp,
      })
        .from(priceHistoryTable)
        .where(sql`${priceHistoryTable.symbol} = ${symbol} AND ${priceHistoryTable.timestamp} >= ${oneHourAgo}`)
        .orderBy(priceHistoryTable.timestamp);

      // Группируем данные по точному времени (каждые 2 секунды) и биржам
      const groupedByTime = new Map<string, { bingx?: number; gate?: number; mexc?: number }>();
      
      for (const row of priceData) {
        // Используем точное время без округления для максимальной детализации
        const timeKey = new Date(row.timestamp).toISOString();
        
        if (!groupedByTime.has(timeKey)) {
          groupedByTime.set(timeKey, {});
        }
        
        const group = groupedByTime.get(timeKey)!;
        const price = parseFloat(row.price);
        
        if (row.exchange === 'bingx') {
          group.bingx = price;
        } else if (row.exchange === 'gate') {
          group.gate = price;
        } else if (row.exchange === 'mexc') {
          group.mexc = price;
        }
      }

      // Формируем данные для графика с отклонениями от среднего значения (каждые 2 секунды)
      const deviationData = Array.from(groupedByTime.entries())
        .filter(([, group]) => {
          // Требуем минимум 1 биржу для расчета отклонений
          const exchanges = [group.bingx, group.gate, group.mexc].filter(p => p !== undefined);
          return exchanges.length >= 1;
        })
        .map(([timestamp, group]) => {
          // Вычисляем среднюю цену от всех доступных бирж в этот момент времени
          const availablePrices = [];
          if (group.bingx && group.bingx > 0) availablePrices.push(group.bingx);
          if (group.gate && group.gate > 0) availablePrices.push(group.gate);
          if (group.mexc && group.mexc > 0) availablePrices.push(group.mexc);
          
          const averagePrice = availablePrices.length > 0 
            ? availablePrices.reduce((a, b) => a + b, 0) / availablePrices.length 
            : 0;

          // Вычисляем отклонения каждой биржи от среднего значения (0% базовая линия = среднее)
          let bingxDeviation = null;
          let gateDeviation = null; 
          let mexcDeviation = null;

          if (averagePrice > 0) {
            if (group.bingx && group.bingx > 0) {
              bingxDeviation = ((group.bingx - averagePrice) / averagePrice * 100);
            }
            
            if (group.gate && group.gate > 0) {
              gateDeviation = ((group.gate - averagePrice) / averagePrice * 100);
            }
            
            if (group.mexc && group.mexc > 0) {
              mexcDeviation = ((group.mexc - averagePrice) / averagePrice * 100);
            }
          }
          
          // Находим максимальный спред между доступными биржами
          const prices = [];
          if (group.bingx) prices.push(group.bingx);
          if (group.gate) prices.push(group.gate);
          if (group.mexc) prices.push(group.mexc);
          
          const maxPrice = Math.max(...prices);
          const minPrice = Math.min(...prices);
          const arbitragePercentage = minPrice > 0 ? ((maxPrice - minPrice) / minPrice * 100) : 0;
          
          return {
            timestamp: timestamp as string,
            bingxDeviation: bingxDeviation !== null ? parseFloat(bingxDeviation.toFixed(3)) : null,
            gateDeviation: gateDeviation !== null ? parseFloat(gateDeviation.toFixed(3)) : null,
            mexcDeviation: mexcDeviation !== null ? parseFloat(mexcDeviation.toFixed(3)) : null,
            bingxPrice: group.bingx || null,
            gatePrice: group.gate || null,
            mexcPrice: group.mexc || null,
            averagePrice: parseFloat(averagePrice.toFixed(6)),
            arbitragePercentage: parseFloat(arbitragePercentage.toFixed(3))
          };
        })
        .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

      return {
        symbol,
        data: deviationData
      };
    } catch (error) {
      console.error('❌ [DatabaseStorage] Ошибка получения данных для графика отклонений:', error);
      return {
        symbol,
        data: []
      };
    }
  }

  // Balance methods
  async getAllBalances(): Promise<Balance[]> {
    try {
      const balances = await db.select().from(balancesTable);
      return balances;
    } catch (error) {
      console.error('❌ [DatabaseStorage] Ошибка получения балансов:', error);
      return [];
    }
  }

  async updateBalance(balance: InsertBalances): Promise<void> {
    try {
      // Ищем существующий баланс для данной биржи и символа
      const existingBalance = await db
        .select()
        .from(balancesTable)
        .where(sql`${balancesTable.exchange} = ${balance.exchange} AND ${balancesTable.symbol} = ${balance.symbol}`);

      if (existingBalance.length > 0) {
        // Обновляем существующий баланс
        await db
          .update(balancesTable)
          .set({
            free: balance.free,
            locked: balance.locked,
            total: balance.total,
            usdtValue: balance.usdtValue,
            lastUpdated: new Date()
          })
          .where(sql`${balancesTable.exchange} = ${balance.exchange} AND ${balancesTable.symbol} = ${balance.symbol}`);
      } else {
        // Создаём новый баланс
        await db.insert(balancesTable).values(balance);
      }

      console.log(`💰 [DatabaseStorage] Баланс обновлён: ${balance.exchange} - ${balance.symbol}: ${balance.total}`);
    } catch (error) {
      console.error('❌ [DatabaseStorage] Ошибка обновления баланса:', error);
      throw error;
    }
  }

  async getTotalBalanceInUSDT(): Promise<string> {
    try {
      const result = await db
        .select({ 
          totalUSDT: sql<string>`COALESCE(SUM(CAST(${balancesTable.usdtValue} as NUMERIC)), 0)::text` 
        })
        .from(balancesTable);
      
      return result[0]?.totalUSDT || "0";
    } catch (error) {
      console.error('❌ [DatabaseStorage] Ошибка получения общего баланса:', error);
      return "0";
    }
  }
}

export const storage = new DatabaseStorage();
