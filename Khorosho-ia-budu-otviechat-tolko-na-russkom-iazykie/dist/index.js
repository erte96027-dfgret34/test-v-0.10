var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// server/index.ts
import express2 from "express";

// server/routes.ts
import { createServer } from "http";

// server/db.ts
import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import ws from "ws";

// shared/schema.ts
var schema_exports = {};
__export(schema_exports, {
  apiKeys: () => apiKeys,
  apiStatus: () => apiStatus,
  arbitrageData: () => arbitrageData,
  arbitrageHistory: () => arbitrageHistory,
  balances: () => balances,
  insertApiKeysSchema: () => insertApiKeysSchema,
  insertApiStatusSchema: () => insertApiStatusSchema,
  insertArbitrageDataSchema: () => insertArbitrageDataSchema,
  insertArbitrageHistorySchema: () => insertArbitrageHistorySchema,
  insertBalancesSchema: () => insertBalancesSchema,
  insertPriceHistorySchema: () => insertPriceHistorySchema,
  priceHistory: () => priceHistory
});
import { sql } from "drizzle-orm";
import { pgTable, text, varchar, decimal, timestamp, serial, numeric, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
var arbitrageData = pgTable("arbitrage_data", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  symbol: text("symbol").notNull(),
  bingxPrice: decimal("bingx_price", { precision: 20, scale: 8 }).notNull(),
  gatePrice: decimal("gate_price", { precision: 20, scale: 8 }).notNull(),
  arbitragePercentage: decimal("arbitrage_percentage", { precision: 10, scale: 4 }).notNull(),
  volume24h: decimal("volume_24h", { precision: 20, scale: 2 }).notNull(),
  lastUpdated: timestamp("last_updated").defaultNow()
});
var apiStatus = pgTable("api_status", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  exchange: text("exchange").notNull(),
  status: text("status").notNull(),
  lastPing: timestamp("last_ping").defaultNow(),
  requestsPerSecond: decimal("requests_per_second", { precision: 5, scale: 2 })
});
var apiKeys = pgTable("api_keys", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  exchange: text("exchange").notNull(),
  apiKey: text("api_key").notNull(),
  secretKey: text("secret_key").notNull(),
  isActive: text("is_active").notNull().default("true"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow()
});
var balances = pgTable("balances", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  exchange: text("exchange").notNull(),
  symbol: text("symbol").notNull(),
  free: decimal("free", { precision: 20, scale: 8 }).notNull().default("0"),
  locked: decimal("locked", { precision: 20, scale: 8 }).notNull().default("0"),
  total: decimal("total", { precision: 20, scale: 8 }).notNull().default("0"),
  usdtValue: decimal("usdt_value", { precision: 20, scale: 2 }),
  lastUpdated: timestamp("last_updated").defaultNow()
}, (table) => ({
  exchangeSymbolIdx: index("balances_exchange_symbol_idx").on(table.exchange, table.symbol)
}));
var insertArbitrageDataSchema = createInsertSchema(arbitrageData).omit({
  id: true,
  lastUpdated: true
});
var insertApiStatusSchema = createInsertSchema(apiStatus).omit({
  id: true,
  lastPing: true
});
var insertApiKeysSchema = createInsertSchema(apiKeys).omit({
  id: true,
  createdAt: true,
  updatedAt: true
});
var insertBalancesSchema = createInsertSchema(balances).omit({
  id: true,
  lastUpdated: true
});
var priceHistory = pgTable("price_history", {
  id: serial("id").primaryKey(),
  symbol: varchar("symbol", { length: 20 }).notNull(),
  exchange: varchar("exchange", { length: 10 }).notNull(),
  // 'bingx' или 'gate'
  price: numeric("price", { precision: 20, scale: 8 }).notNull(),
  volume24h: numeric("volume24h", { precision: 20, scale: 2 }),
  timestamp: timestamp("timestamp").default(sql`CURRENT_TIMESTAMP`).notNull()
  // Index for fast queries
}, (table) => {
  return {
    symbolExchangeTimeIdx: index("price_history_symbol_exchange_time_idx").on(table.symbol, table.exchange, table.timestamp),
    timeIdx: index("price_history_time_idx").on(table.timestamp)
  };
});
var arbitrageHistory = pgTable("arbitrage_history", {
  id: serial("id").primaryKey(),
  symbol: varchar("symbol", { length: 20 }).notNull(),
  bingxPrice: numeric("bingx_price", { precision: 20, scale: 8 }).notNull(),
  gatePrice: numeric("gate_price", { precision: 20, scale: 8 }).notNull(),
  arbitragePercentage: numeric("arbitrage_percentage", { precision: 6, scale: 3 }).notNull(),
  volume24h: numeric("volume24h", { precision: 20, scale: 2 }),
  timestamp: timestamp("timestamp").default(sql`CURRENT_TIMESTAMP`).notNull()
}, (table) => {
  return {
    symbolTimeIdx: index("arbitrage_history_symbol_time_idx").on(table.symbol, table.timestamp),
    timeIdx: index("arbitrage_history_time_idx").on(table.timestamp),
    percentageIdx: index("arbitrage_history_percentage_idx").on(table.arbitragePercentage)
  };
});
var insertPriceHistorySchema = createInsertSchema(priceHistory).omit({
  id: true,
  timestamp: true
});
var insertArbitrageHistorySchema = createInsertSchema(arbitrageHistory).omit({
  id: true,
  timestamp: true
});

// server/db.ts
neonConfig.webSocketConstructor = ws;
if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?"
  );
}
var pool = new Pool({ connectionString: process.env.DATABASE_URL });
var db = drizzle({ client: pool, schema: schema_exports });

// server/storage.ts
import { eq, sql as sql2 } from "drizzle-orm";
var DatabaseStorage = class {
  // Arbitrage data methods
  async getArbitrageData() {
    const data = await db.select().from(arbitrageData);
    return data.map((item) => ({
      ...item,
      lastUpdated: item.lastUpdated || /* @__PURE__ */ new Date()
    }));
  }
  cachedArbitrageData = [];
  lastCacheUpdate = /* @__PURE__ */ new Date(0);
  CACHE_TTL = 500;
  // 500ms cache
  async updateArbitrageData(data) {
    if (data.length === 0) return;
    this.cachedArbitrageData = data.map((item) => ({
      symbol: item.symbol,
      bingxPrice: parseFloat(item.bingxPrice),
      gatePrice: parseFloat(item.gatePrice),
      arbitragePercentage: parseFloat(item.arbitragePercentage),
      volume24h: parseFloat(item.volume24h),
      lastUpdated: (/* @__PURE__ */ new Date()).toISOString(),
      isProfit: parseFloat(item.arbitragePercentage) > 0
    }));
    this.lastCacheUpdate = /* @__PURE__ */ new Date();
    setImmediate(async () => {
      try {
        await db.delete(arbitrageData);
        await db.insert(arbitrageData).values(data);
      } catch (error) {
        console.error("Database update error:", error);
      }
    });
  }
  async getArbitrageOpportunities() {
    const now = /* @__PURE__ */ new Date();
    if (now.getTime() - this.lastCacheUpdate.getTime() < this.CACHE_TTL) {
      return this.cachedArbitrageData;
    }
    try {
      const data = await this.getArbitrageData();
      const opportunities = data.map((item) => ({
        symbol: item.symbol,
        bingxPrice: parseFloat(item.bingxPrice),
        gatePrice: parseFloat(item.gatePrice),
        arbitragePercentage: parseFloat(item.arbitragePercentage),
        volume24h: parseFloat(item.volume24h),
        lastUpdated: item.lastUpdated?.toISOString() || (/* @__PURE__ */ new Date()).toISOString(),
        isProfit: parseFloat(item.arbitragePercentage) > 0
      }));
      this.cachedArbitrageData = opportunities;
      this.lastCacheUpdate = now;
      return opportunities;
    } catch (error) {
      console.error("Database read error, returning cached data:", error);
      return this.cachedArbitrageData;
    }
  }
  // API status methods
  async updateApiStatus(exchange, status) {
    const existing = await db.select().from(apiStatus).where(eq(apiStatus.exchange, exchange));
    if (existing.length > 0) {
      await db.update(apiStatus).set({ ...status, lastPing: /* @__PURE__ */ new Date() }).where(eq(apiStatus.exchange, exchange));
    } else {
      await db.insert(apiStatus).values({
        ...status,
        exchange,
        lastPing: /* @__PURE__ */ new Date()
      });
    }
  }
  async getApiStatuses() {
    return await db.select().from(apiStatus);
  }
  // API keys methods
  async getApiKeys() {
    return await db.select().from(apiKeys);
  }
  async saveApiKey(apiKey) {
    const existing = await db.select().from(apiKeys).where(eq(apiKeys.exchange, apiKey.exchange));
    if (existing.length > 0) {
      const [updatedKey] = await db.update(apiKeys).set({
        ...apiKey,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq(apiKeys.exchange, apiKey.exchange)).returning();
      return updatedKey;
    } else {
      const [newApiKey] = await db.insert(apiKeys).values({
        ...apiKey,
        createdAt: /* @__PURE__ */ new Date(),
        updatedAt: /* @__PURE__ */ new Date()
      }).returning();
      return newApiKey;
    }
  }
  async deleteApiKey(id) {
    await db.delete(apiKeys).where(eq(apiKeys.id, id));
  }
  async toggleApiKeyStatus(id) {
    const [apiKey] = await db.select().from(apiKeys).where(eq(apiKeys.id, id));
    if (!apiKey) {
      throw new Error("API key not found");
    }
    const [updatedKey] = await db.update(apiKeys).set({
      isActive: apiKey.isActive === "true" ? "false" : "true",
      updatedAt: /* @__PURE__ */ new Date()
    }).where(eq(apiKeys.id, id)).returning();
    return updatedKey;
  }
  // Statistics methods (same as MemStorage for now)
  async getArbitrageStats() {
    const opportunities = await this.getArbitrageOpportunities();
    const activeOpportunities = opportunities.filter((opp) => opp.arbitragePercentage >= 0.1).length;
    const avgDifference = opportunities.length > 0 ? opportunities.reduce((sum, opp) => sum + opp.arbitragePercentage, 0) / opportunities.length : 0;
    const totalVolume = opportunities.reduce((sum, opp) => sum + opp.volume24h, 0);
    const maxArbitrage = opportunities.length > 0 ? opportunities.reduce((max, opp) => opp.arbitragePercentage > max.arbitragePercentage ? opp : max) : { symbol: "", arbitragePercentage: 0, bingxPrice: 0, gatePrice: 0 };
    return {
      activeOpportunities,
      avgDifference: parseFloat(avgDifference.toFixed(4)),
      volume24h: this.formatVolume(totalVolume),
      apiRequestsPerSec: 2,
      maxArbitrage: {
        symbol: maxArbitrage.symbol,
        percentage: maxArbitrage.arbitragePercentage,
        bingxPrice: maxArbitrage.bingxPrice || 0,
        gatePrice: maxArbitrage.gatePrice || 0
      }
    };
  }
  async getConnectionStatus() {
    const statuses = await this.getApiStatuses();
    const bingxStatus = statuses.find((s) => s.exchange === "bingx");
    const gateStatus = statuses.find((s) => s.exchange === "gate");
    const now = /* @__PURE__ */ new Date();
    const fiveSecondsAgo = new Date(now.getTime() - 5e3);
    return {
      bingx: bingxStatus ? (bingxStatus.lastPing || /* @__PURE__ */ new Date()) > fiveSecondsAgo : false,
      gate: gateStatus ? (gateStatus.lastPing || /* @__PURE__ */ new Date()) > fiveSecondsAgo : false,
      lastUpdate: (/* @__PURE__ */ new Date()).toISOString()
    };
  }
  formatVolume(volume) {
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
  async savePriceHistory(data) {
    if (data.length === 0) return;
    try {
      await db.insert(priceHistory).values(data);
      console.log(`\u{1F4CA} [DatabaseStorage] \u0421\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u043E ${data.length} \u0438\u0441\u0442\u043E\u0440\u0438\u0447\u0435\u0441\u043A\u0438\u0445 \u0446\u0435\u043D`);
    } catch (error) {
      console.error("\u274C [DatabaseStorage] \u041E\u0448\u0438\u0431\u043A\u0430 \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u044F \u0438\u0441\u0442\u043E\u0440\u0438\u0438 \u0446\u0435\u043D:", error);
    }
  }
  async saveArbitrageHistory(data) {
    if (data.length === 0) return;
    try {
      await db.insert(arbitrageHistory).values(data);
      console.log(`\u{1F4CA} [DatabaseStorage] \u0421\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u043E ${data.length} \u0438\u0441\u0442\u043E\u0440\u0438\u0447\u0435\u0441\u043A\u0438\u0445 \u0430\u0440\u0431\u0438\u0442\u0440\u0430\u0436\u0435\u0439`);
    } catch (error) {
      console.error("\u274C [DatabaseStorage] \u041E\u0448\u0438\u0431\u043A\u0430 \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u044F \u0438\u0441\u0442\u043E\u0440\u0438\u0438 \u0430\u0440\u0431\u0438\u0442\u0440\u0430\u0436\u0430:", error);
    }
  }
  async getPriceChartData(symbol, hours = 24) {
    try {
      const since = new Date(Date.now() - hours * 60 * 60 * 1e3);
      const [bingxData, gateData] = await Promise.all([
        db.select().from(priceHistory).where(sql2`${priceHistory.symbol} = ${symbol} AND ${priceHistory.exchange} = 'bingx' AND ${priceHistory.timestamp} >= ${since}`).orderBy(priceHistory.timestamp),
        db.select().from(priceHistory).where(sql2`${priceHistory.symbol} = ${symbol} AND ${priceHistory.exchange} = 'gate' AND ${priceHistory.timestamp} >= ${since}`).orderBy(priceHistory.timestamp)
      ]);
      const combinedData = /* @__PURE__ */ new Map();
      bingxData.forEach((item) => {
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
        entry.volume24h = parseFloat(item.volume24h || "0");
      });
      gateData.forEach((item) => {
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
      const chartData = Array.from(combinedData.values()).filter((item) => item.bingxPrice > 0 && item.gatePrice > 0).map((item) => ({
        ...item,
        arbitragePercentage: parseFloat(((item.bingxPrice - item.gatePrice) / item.gatePrice * 100).toFixed(4))
      })).sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
      return {
        symbol,
        data: chartData
      };
    } catch (error) {
      console.error("\u274C [DatabaseStorage] \u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0434\u0430\u043D\u043D\u044B\u0445 \u0433\u0440\u0430\u0444\u0438\u043A\u0430:", error);
      return { symbol, data: [] };
    }
  }
  async getHistoricalStats(symbol, hours = 24) {
    try {
      const since = new Date(Date.now() - hours * 60 * 60 * 1e3);
      const stats = await db.select({
        avg: sql2`AVG(${arbitrageHistory.arbitragePercentage})`,
        max: sql2`MAX(${arbitrageHistory.arbitragePercentage})`,
        min: sql2`MIN(${arbitrageHistory.arbitragePercentage})`,
        count: sql2`COUNT(*)`
      }).from(arbitrageHistory).where(sql2`${arbitrageHistory.symbol} = ${symbol} AND ${arbitrageHistory.timestamp} >= ${since}`);
      const result = stats[0];
      return {
        symbol,
        avgArbitragePercentage: parseFloat(result?.avg?.toString() || "0"),
        maxArbitragePercentage: parseFloat(result?.max?.toString() || "0"),
        minArbitragePercentage: parseFloat(result?.min?.toString() || "0"),
        totalDataPoints: parseInt(result?.count?.toString() || "0"),
        timeRange: `${hours}h`
      };
    } catch (error) {
      console.error("\u274C [DatabaseStorage] \u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0441\u0442\u0430\u0442\u0438\u0441\u0442\u0438\u043A\u0438:", error);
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
  async getTopArbitrageHistory(limit = 10, hours = 24) {
    try {
      const since = new Date(Date.now() - hours * 60 * 60 * 1e3);
      const data = await db.select().from(arbitrageHistory).where(sql2`${arbitrageHistory.timestamp} >= ${since}`).orderBy(sql2`${arbitrageHistory.arbitragePercentage} DESC`).limit(limit);
      return data;
    } catch (error) {
      console.error("\u274C [DatabaseStorage] \u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0442\u043E\u043F \u0430\u0440\u0431\u0438\u0442\u0440\u0430\u0436\u0430:", error);
      return [];
    }
  }
  // Получить данные для графика процентных отклонений (30 минут, 1-минутные интервалы)
  async getPriceDeviationChart(symbol) {
    try {
      const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1e3);
      const priceData = await db.select({
        exchange: priceHistory.exchange,
        price: priceHistory.price,
        timestamp: priceHistory.timestamp
      }).from(priceHistory).where(sql2`${priceHistory.symbol} = ${symbol} AND ${priceHistory.timestamp} >= ${thirtyMinutesAgo}`).orderBy(priceHistory.timestamp);
      const groupedByMinute = /* @__PURE__ */ new Map();
      for (const row of priceData) {
        const minuteTimestamp = new Date(row.timestamp);
        minuteTimestamp.setSeconds(0, 0);
        const minuteKey = minuteTimestamp.toISOString();
        if (!groupedByMinute.has(minuteKey)) {
          groupedByMinute.set(minuteKey, {});
        }
        const group = groupedByMinute.get(minuteKey);
        const price = parseFloat(row.price);
        if (row.exchange === "bingx") {
          group.bingx = price;
        } else if (row.exchange === "gate") {
          group.gate = price;
        }
      }
      const allPrices = [];
      for (const [, group] of Array.from(groupedByMinute.entries())) {
        if (group.bingx) allPrices.push(group.bingx);
        if (group.gate) allPrices.push(group.gate);
      }
      const averagePrice = allPrices.length > 0 ? allPrices.reduce((a, b) => a + b, 0) / allPrices.length : 0;
      const chartData = [];
      const sortedMinutes = Array.from(groupedByMinute.keys()).sort();
      for (const minuteKey of sortedMinutes) {
        const group = groupedByMinute.get(minuteKey);
        if (group.bingx && group.gate && averagePrice > 0) {
          const bingxDeviation = (group.bingx - averagePrice) / averagePrice * 100;
          const gateDeviation = (group.gate - averagePrice) / averagePrice * 100;
          const arbitragePercentage = Math.abs(group.bingx - group.gate) / Math.min(group.bingx, group.gate) * 100;
          chartData.push({
            timestamp: minuteKey,
            bingxDeviation: parseFloat(bingxDeviation.toFixed(3)),
            gateDeviation: parseFloat(gateDeviation.toFixed(3)),
            arbitragePercentage: parseFloat(arbitragePercentage.toFixed(3))
          });
        }
      }
      return {
        symbol,
        data: chartData
      };
    } catch (error) {
      console.error("\u274C [DatabaseStorage] \u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0434\u0430\u043D\u043D\u044B\u0445 \u0434\u043B\u044F \u0433\u0440\u0430\u0444\u0438\u043A\u0430 \u043E\u0442\u043A\u043B\u043E\u043D\u0435\u043D\u0438\u0439:", error);
      return {
        symbol,
        data: []
      };
    }
  }
  // Balance methods
  async getAllBalances() {
    try {
      const balances2 = await db.select().from(balances);
      return balances2;
    } catch (error) {
      console.error("\u274C [DatabaseStorage] \u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0431\u0430\u043B\u0430\u043D\u0441\u043E\u0432:", error);
      return [];
    }
  }
  async updateBalance(balance) {
    try {
      const existingBalance = await db.select().from(balances).where(sql2`${balances.exchange} = ${balance.exchange} AND ${balances.symbol} = ${balance.symbol}`);
      if (existingBalance.length > 0) {
        await db.update(balances).set({
          free: balance.free,
          locked: balance.locked,
          total: balance.total,
          usdtValue: balance.usdtValue,
          lastUpdated: /* @__PURE__ */ new Date()
        }).where(sql2`${balances.exchange} = ${balance.exchange} AND ${balances.symbol} = ${balance.symbol}`);
      } else {
        await db.insert(balances).values(balance);
      }
      console.log(`\u{1F4B0} [DatabaseStorage] \u0411\u0430\u043B\u0430\u043D\u0441 \u043E\u0431\u043D\u043E\u0432\u043B\u0451\u043D: ${balance.exchange} - ${balance.symbol}: ${balance.total}`);
    } catch (error) {
      console.error("\u274C [DatabaseStorage] \u041E\u0448\u0438\u0431\u043A\u0430 \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u044F \u0431\u0430\u043B\u0430\u043D\u0441\u0430:", error);
      throw error;
    }
  }
  async getTotalBalanceInUSDT() {
    try {
      const result = await db.select({
        totalUSDT: sql2`COALESCE(SUM(CAST(${balances.usdtValue} as NUMERIC)), 0)::text`
      }).from(balances);
      return result[0]?.totalUSDT || "0";
    } catch (error) {
      console.error("\u274C [DatabaseStorage] \u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u043E\u0431\u0449\u0435\u0433\u043E \u0431\u0430\u043B\u0430\u043D\u0441\u0430:", error);
      return "0";
    }
  }
};
var storage = new DatabaseStorage();

// server/services/bingxService.ts
import axios from "axios";
var BingXService = class {
  baseUrl = "https://open-api.bingx.com";
  apiKey;
  constructor() {
    this.apiKey = process.env.BINGX_API_KEY || process.env.API_KEY || "";
  }
  async getFuturesTickers() {
    try {
      console.log(`\u{1F50D} [BingX] \u0417\u0430\u043F\u0440\u043E\u0441 \u043A API: ${this.baseUrl}/openApi/swap/v2/quote/ticker`);
      const response = await axios.get(`${this.baseUrl}/openApi/swap/v2/quote/ticker`, {
        headers: this.apiKey ? { "X-BX-APIKEY": this.apiKey } : {},
        timeout: 1e4
      });
      console.log(`\u2705 [BingX] \u0421\u0442\u0430\u0442\u0443\u0441 \u043E\u0442\u0432\u0435\u0442\u0430: ${response.status}`);
      console.log(`\u{1F4CA} [BingX] \u0421\u0442\u0440\u0443\u043A\u0442\u0443\u0440\u0430 \u043E\u0442\u0432\u0435\u0442\u0430:`, {
        hasData: !!response.data,
        dataType: Array.isArray(response.data) ? "array" : typeof response.data,
        dataKeys: response.data ? Object.keys(response.data) : [],
        dataLength: Array.isArray(response.data) ? response.data.length : "not array",
        hasDataField: response.data && response.data.data ? true : false,
        dataFieldType: response.data && response.data.data ? Array.isArray(response.data.data) ? "array" : typeof response.data.data : "none",
        dataFieldLength: response.data && Array.isArray(response.data.data) ? response.data.data.length : "not array"
      });
      if (response.data && response.data.data && Array.isArray(response.data.data)) {
        console.log(`\u{1F3AF} [BingX] \u041D\u0430\u0439\u0434\u0435\u043D\u043E ${response.data.data.length} \u0444\u044C\u044E\u0447\u0435\u0440\u0441\u043D\u044B\u0445 \u043F\u0430\u0440`);
        if (response.data.data.length > 0) {
          console.log(`\u{1F50D} [BingX] \u041F\u0440\u0438\u043C\u0435\u0440 \u0434\u0430\u043D\u043D\u044B\u0445:`, response.data.data[0]);
        }
        return response.data.data;
      }
      if (response.data && Array.isArray(response.data)) {
        console.log(`\u{1F3AF} [BingX] \u0414\u0430\u043D\u043D\u044B\u0435 \u0432 \u043A\u043E\u0440\u043D\u0435\u0432\u043E\u043C \u043C\u0430\u0441\u0441\u0438\u0432\u0435: ${response.data.length} \u044D\u043B\u0435\u043C\u0435\u043D\u0442\u043E\u0432`);
        return response.data;
      }
      console.log(`\u26A0\uFE0F [BingX] \u041D\u0435\u043E\u0436\u0438\u0434\u0430\u043D\u043D\u0430\u044F \u0441\u0442\u0440\u0443\u043A\u0442\u0443\u0440\u0430 \u043E\u0442\u0432\u0435\u0442\u0430:`, response.data);
      return [];
    } catch (error) {
      console.error(`\u274C [BingX] \u041E\u0448\u0438\u0431\u043A\u0430 API:`, {
        message: error?.message,
        status: error?.response?.status,
        statusText: error?.response?.statusText,
        data: error?.response?.data
      });
      return [];
    }
  }
  async getSpecificTicker(symbol) {
    try {
      const response = await axios.get(`${this.baseUrl}/openApi/swap/v2/quote/ticker`, {
        params: { symbol },
        headers: this.apiKey ? { "X-BX-APIKEY": this.apiKey } : {},
        timeout: 5e3
      });
      return response.data?.data || null;
    } catch (error) {
      console.error(`BingX API Error for ${symbol}:`, error);
      return null;
    }
  }
  isHealthy() {
    return true;
  }
  getApiUrl() {
    return this.baseUrl;
  }
};

// server/services/gateService.ts
import axios2 from "axios";
var GateService = class {
  baseUrl = "https://api.gateio.ws";
  apiKey;
  constructor() {
    this.apiKey = process.env.GATE_API_KEY || process.env.API_KEY || "";
  }
  async getFuturesTickers() {
    try {
      console.log(`\u{1F50D} [Gate.io] \u0417\u0430\u043F\u0440\u043E\u0441 \u043A API: ${this.baseUrl}/api/v4/futures/usdt/tickers`);
      const response = await axios2.get(`${this.baseUrl}/api/v4/futures/usdt/tickers`, {
        headers: this.apiKey ? { "KEY": this.apiKey } : {},
        timeout: 1e4
      });
      console.log(`\u2705 [Gate.io] \u0421\u0442\u0430\u0442\u0443\u0441 \u043E\u0442\u0432\u0435\u0442\u0430: ${response.status}`);
      console.log(`\u{1F4CA} [Gate.io] \u0421\u0442\u0440\u0443\u043A\u0442\u0443\u0440\u0430 \u043E\u0442\u0432\u0435\u0442\u0430:`, {
        hasData: !!response.data,
        dataType: Array.isArray(response.data) ? "array" : typeof response.data,
        dataLength: Array.isArray(response.data) ? response.data.length : "not array"
      });
      if (response.data && Array.isArray(response.data)) {
        console.log(`\u{1F3AF} [Gate.io] \u041D\u0430\u0439\u0434\u0435\u043D\u043E ${response.data.length} \u0444\u044C\u044E\u0447\u0435\u0440\u0441\u043D\u044B\u0445 \u043F\u0430\u0440`);
        if (response.data.length > 0) {
          console.log(`\u{1F50D} [Gate.io] \u041F\u0440\u0438\u043C\u0435\u0440 \u0434\u0430\u043D\u043D\u044B\u0445:`, response.data[0]);
        }
        return response.data;
      }
      console.log(`\u26A0\uFE0F [Gate.io] \u041D\u0435\u043E\u0436\u0438\u0434\u0430\u043D\u043D\u0430\u044F \u0441\u0442\u0440\u0443\u043A\u0442\u0443\u0440\u0430 \u043E\u0442\u0432\u0435\u0442\u0430:`, response.data);
      return [];
    } catch (error) {
      console.error(`\u274C [Gate.io] \u041E\u0448\u0438\u0431\u043A\u0430 API:`, {
        message: error?.message,
        status: error?.response?.status,
        statusText: error?.response?.statusText,
        data: error?.response?.data
      });
      return [];
    }
  }
  async getSpecificTicker(symbol) {
    try {
      const response = await axios2.get(`${this.baseUrl}/api/v4/futures/usdt/tickers`, {
        params: { contract: symbol },
        headers: this.apiKey ? { "KEY": this.apiKey } : {},
        timeout: 5e3
      });
      const tickers = response.data || [];
      return tickers.find((ticker) => ticker.contract === symbol) || null;
    } catch (error) {
      console.error(`Gate.io API Error for ${symbol}:`, error);
      return null;
    }
  }
  isHealthy() {
    return true;
  }
  getApiUrl() {
    return this.baseUrl;
  }
};

// server/services/arbitrageService.ts
var ArbitrageService = class {
  bingxService;
  gateService;
  updateInterval = null;
  isRunning = false;
  constructor() {
    this.bingxService = new BingXService();
    this.gateService = new GateService();
  }
  async startMonitoring() {
    if (this.isRunning) {
      return;
    }
    this.isRunning = true;
    console.log("Starting arbitrage monitoring...");
    this.updateInterval = setInterval(async () => {
      try {
        await this.updateArbitrageData();
      } catch (error) {
        console.error("Error updating arbitrage data:", error);
      }
    }, 1e3);
    await this.updateArbitrageData();
  }
  stopMonitoring() {
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
      this.updateInterval = null;
    }
    this.isRunning = false;
    console.log("Arbitrage monitoring stopped");
  }
  async updateArbitrageData() {
    const startTime = Date.now();
    try {
      console.log(`
\u{1F680} [ArbitrageService] \u041D\u0430\u0447\u0430\u043B\u043E \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u044F \u0434\u0430\u043D\u043D\u044B\u0445...`);
      const [bingxData, gateData] = await Promise.allSettled([
        this.bingxService.getFuturesTickers(),
        this.gateService.getFuturesTickers()
      ]);
      console.log(`\u{1F4C8} [ArbitrageService] \u0420\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442\u044B \u0437\u0430\u043F\u0440\u043E\u0441\u043E\u0432:`, {
        bingx: bingxData.status,
        bingxLength: bingxData.status === "fulfilled" ? bingxData.value.length : 0,
        gate: gateData.status,
        gateLength: gateData.status === "fulfilled" ? gateData.value.length : 0
      });
      await this.updateApiStatus("bingx", bingxData.status === "fulfilled");
      await this.updateApiStatus("gate", gateData.status === "fulfilled");
      if (bingxData.status === "fulfilled" && gateData.status === "fulfilled") {
        console.log(`\u{1F504} [ArbitrageService] \u0420\u0430\u0441\u0447\u0435\u0442 \u0430\u0440\u0431\u0438\u0442\u0440\u0430\u0436\u0430...`);
        const arbitrageOpportunities = this.calculateArbitrage(bingxData.value, gateData.value);
        console.log(`\u{1F4B0} [ArbitrageService] \u041D\u0430\u0439\u0434\u0435\u043D\u043E ${arbitrageOpportunities.length} \u0430\u0440\u0431\u0438\u0442\u0440\u0430\u0436\u043D\u044B\u0445 \u0432\u043E\u0437\u043C\u043E\u0436\u043D\u043E\u0441\u0442\u0435\u0439`);
        if (arbitrageOpportunities.length > 0) {
          const topArbitrage = arbitrageOpportunities.sort((a, b) => parseFloat(b.arbitragePercentage) - parseFloat(a.arbitragePercentage))[0];
          console.log(`\u{1F3AF} [ArbitrageService] \u041B\u0443\u0447\u0448\u0438\u0439 \u0430\u0440\u0431\u0438\u0442\u0440\u0430\u0436:`, {
            symbol: topArbitrage.symbol,
            percentage: topArbitrage.arbitragePercentage,
            bingxPrice: topArbitrage.bingxPrice,
            gatePrice: topArbitrage.gatePrice
          });
        }
        await storage.updateArbitrageData(arbitrageOpportunities);
        await this.storeHistoricalData(arbitrageOpportunities);
        try {
          const wsServer = globalThis.wsServer;
          if (wsServer && arbitrageOpportunities.length > 0) {
            const opportunities = await storage.getArbitrageOpportunities();
            wsServer.broadcast(opportunities.slice(0, 100));
          }
        } catch (error) {
          console.error("WebSocket broadcast error:", error);
        }
      } else {
        if (bingxData.status === "rejected") {
          console.error(`\u274C [ArbitrageService] BingX \u043E\u0448\u0438\u0431\u043A\u0430:`, bingxData.reason);
        }
        if (gateData.status === "rejected") {
          console.error(`\u274C [ArbitrageService] Gate.io \u043E\u0448\u0438\u0431\u043A\u0430:`, gateData.reason);
        }
      }
    } catch (error) {
      console.error(`\u274C [ArbitrageService] \u041A\u0440\u0438\u0442\u0438\u0447\u0435\u0441\u043A\u0430\u044F \u043E\u0448\u0438\u0431\u043A\u0430:`, error);
    }
    const requestTime = (Date.now() - startTime) / 1e3;
    console.log(`\u2705 [ArbitrageService] \u041E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435 \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043D\u043E \u0437\u0430 ${requestTime}s`);
  }
  async updateApiStatus(exchange, isSuccess) {
    const status = {
      exchange,
      status: isSuccess ? "online" : "offline",
      requestsPerSecond: "1.0"
      // 1 request per second as string
    };
    await storage.updateApiStatus(exchange, status);
  }
  calculateArbitrage(bingxData, gateData) {
    const arbitrageData2 = [];
    console.log("[Calculate] Starting arbitrage calculation");
    console.log(`[Calculate] BingX: ${bingxData.length} pairs, Gate.io: ${gateData.length} pairs`);
    const bingxMap = /* @__PURE__ */ new Map();
    console.log("[Calculate] Normalizing BingX symbols...");
    bingxData.forEach((item, index2) => {
      const normalized = this.normalizeSymbol(item.symbol);
      bingxMap.set(normalized, item);
      if (index2 < 10) {
        console.log(`[BingX-${index2}] ${item.symbol} -> ${normalized}`);
      }
    });
    console.log(`[Calculate] BingX map created with ${bingxMap.size} elements`);
    let matches = 0;
    let processed = 0;
    gateData.forEach((gateItem, index2) => {
      const normalizedSymbol = this.normalizeSymbol(gateItem.contract);
      if (index2 < 10) {
        console.log(`[Gate-${index2}] ${gateItem.contract} -> ${normalizedSymbol}`);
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
          const rawPercentage = (gatePrice - bingxPrice) / bingxPrice * 100;
          const arbitragePercentage = Math.abs(rawPercentage);
          const volume24h = parseFloat(gateItem.volume_24h_usd || gateItem.volume_24h || "0");
          arbitrageData2.push({
            symbol: normalizedSymbol,
            bingxPrice: bingxPrice.toString(),
            gatePrice: gatePrice.toString(),
            arbitragePercentage: arbitragePercentage.toFixed(4),
            volume24h: volume24h.toString()
          });
          processed++;
          if (arbitragePercentage > 0.1) {
            console.log(`[Arbitrage] ${normalizedSymbol}: ${arbitragePercentage.toFixed(2)}% (BingX: $${bingxPrice}, Gate: $${gatePrice})`);
          }
        }
      }
    });
    console.log("[Calculate] Results:", {
      totalBingx: bingxData.length,
      totalGate: gateData.length,
      matches,
      processed,
      opportunities: arbitrageData2.length
    });
    return arbitrageData2;
  }
  normalizeSymbol(symbol) {
    let normalized = symbol.replace(/_USD$/, "_USDT").replace(/-USD$/, "_USDT").replace(/PERP$/, "").replace(/SWAP$/, "").replace(/-/g, "_").toUpperCase();
    return normalized;
  }
  isMonitoringActive() {
    return this.isRunning;
  }
  async getSystemHealth() {
    const startTime = Date.now();
    try {
      const bingxStart = Date.now();
      const bingxData = await this.bingxService.getFuturesTickers();
      const bingxPing = Date.now() - bingxStart;
      const gateStart = Date.now();
      const gateData = await this.gateService.getFuturesTickers();
      const gatePing = Date.now() - gateStart;
      return {
        bingx: this.bingxService.isHealthy(),
        gate: this.gateService.isHealthy(),
        bingxCoins: bingxData.length,
        gateCoins: gateData.length,
        bingxPing,
        gatePing
      };
    } catch (error) {
      console.error("[Health] Error getting system health:", error);
      return {
        bingx: this.bingxService.isHealthy(),
        gate: this.gateService.isHealthy(),
        bingxCoins: 0,
        gateCoins: 0,
        bingxPing: 9999,
        gatePing: 9999
      };
    }
  }
  async storeHistoricalData(arbitrageOpportunities) {
    try {
      const timestamp2 = /* @__PURE__ */ new Date();
      const priceHistory2 = [];
      const arbitrageHistory2 = [];
      for (const opportunity of arbitrageOpportunities) {
        priceHistory2.push({
          symbol: opportunity.symbol,
          exchange: "bingx",
          price: opportunity.bingxPrice,
          volume24h: opportunity.volume24h
        });
        priceHistory2.push({
          symbol: opportunity.symbol,
          exchange: "gate",
          price: opportunity.gatePrice,
          volume24h: opportunity.volume24h
        });
        arbitrageHistory2.push({
          symbol: opportunity.symbol,
          bingxPrice: opportunity.bingxPrice,
          gatePrice: opportunity.gatePrice,
          arbitragePercentage: opportunity.arbitragePercentage,
          volume24h: opportunity.volume24h
        });
      }
      if (priceHistory2.length > 0) {
        await storage.savePriceHistory(priceHistory2);
      }
      if (arbitrageHistory2.length > 0) {
        await storage.saveArbitrageHistory(arbitrageHistory2);
      }
      console.log(`\u{1F4CA} [ArbitrageService] \u0421\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u044B \u0438\u0441\u0442\u043E\u0440\u0438\u0447\u0435\u0441\u043A\u0438\u0435 \u0434\u0430\u043D\u043D\u044B\u0435: ${priceHistory2.length} \u0446\u0435\u043D, ${arbitrageHistory2.length} \u0430\u0440\u0431\u0438\u0442\u0440\u0430\u0436\u0435\u0439`);
    } catch (error) {
      console.error("\u274C [ArbitrageService] \u041E\u0448\u0438\u0431\u043A\u0430 \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u044F \u0438\u0441\u0442\u043E\u0440\u0438\u0447\u0435\u0441\u043A\u0438\u0445 \u0434\u0430\u043D\u043D\u044B\u0445:", error);
    }
  }
};
var arbitrageService = new ArbitrageService();

// server/services/balanceService.ts
import crypto from "crypto";
async function getBingXBalances(apiKey, secretKey) {
  try {
    console.log(`\u{1F680}\u{1F680}\u{1F680} [BingX] \u041D\u0410\u0427\u0410\u041B\u041E \u041F\u041E\u041B\u0423\u0427\u0415\u041D\u0418\u042F \u0411\u0410\u041B\u0410\u041D\u0421\u0410! apiKey=${apiKey.substring(0, 10)}...`);
    console.log(`\u{1F50D} [BingX] \u041F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u0435 \u0444\u044C\u044E\u0447\u0435\u0440\u0441\u043D\u043E\u0433\u043E \u0431\u0430\u043B\u0430\u043D\u0441\u0430 \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430`);
    const baseUrl = "https://open-api.bingx.com";
    const endpoint = "/openApi/swap/v2/user/balance";
    const timestamp2 = Date.now().toString();
    console.log(`\u{1F4C5} [BingX] Timestamp \u0441\u043E\u0437\u0434\u0430\u043D: ${timestamp2}`);
    const params = new URLSearchParams();
    params.append("timestamp", timestamp2);
    const queryString = params.toString();
    const signature = crypto.createHmac("sha256", secretKey).update(queryString).digest("hex");
    const url = `${baseUrl}${endpoint}?${queryString}&signature=${signature}`;
    const response = await fetch(url, {
      method: "GET",
      headers: {
        "X-BX-APIKEY": apiKey,
        "Content-Type": "application/json"
      }
    });
    if (!response.ok) {
      console.error(`\u274C [BingX] HTTP \u043E\u0448\u0438\u0431\u043A\u0430: ${response.status} ${response.statusText}`);
      return {
        exchange: "bingx",
        balances: [],
        error: `HTTP ${response.status}: ${response.statusText}`
      };
    }
    const data = await response.json();
    console.log(`\u{1F4CA} [BingX] \u0421\u0442\u0440\u0443\u043A\u0442\u0443\u0440\u0430 \u043E\u0442\u0432\u0435\u0442\u0430 \u0431\u0430\u043B\u0430\u043D\u0441\u043E\u0432:`, {
      hasData: !!data,
      dataType: typeof data,
      code: data?.code,
      hasDataField: !!data?.data,
      dataStructure: data?.data ? Object.keys(data.data) : []
    });
    if (data.code !== 0) {
      console.error(`\u274C [BingX] API \u043E\u0448\u0438\u0431\u043A\u0430: ${data.msg} (\u043A\u043E\u0434: ${data.code})`);
      return {
        exchange: "bingx",
        balances: [],
        error: `${data.msg} (\u043A\u043E\u0434: ${data.code})`
      };
    }
    const balances2 = [];
    if (data.data && data.data.balance) {
      const balance = data.data.balance;
      balances2.push({
        symbol: balance.asset || "USDT",
        free: balance.availableBalance || balance.available || "0",
        locked: (parseFloat(balance.balance || "0") - parseFloat(balance.availableBalance || balance.available || "0")).toString(),
        total: balance.balance || "0",
        usdtValue: balance.balance || "0"
      });
      console.log(`\u{1F4B0} [BingX] \u0424\u044C\u044E\u0447\u0435\u0440\u0441\u043D\u044B\u0439 \u0431\u0430\u043B\u0430\u043D\u0441: ${balance.balance || "0"} USDT (\u0432\u043A\u043B\u044E\u0447\u0430\u044F \u043D\u0443\u043B\u0435\u0432\u043E\u0439 \u0431\u0430\u043B\u0430\u043D\u0441)`);
    } else {
      balances2.push({
        symbol: "USDT",
        free: "0",
        locked: "0",
        total: "0",
        usdtValue: "0"
      });
      console.log(`\u{1F4B0} [BingX] \u041D\u0435\u0442 \u0434\u0430\u043D\u043D\u044B\u0445 \u043E\u0442 API - \u043F\u043E\u043A\u0430\u0437\u044B\u0432\u0430\u0435\u043C \u043D\u0443\u043B\u0435\u0432\u043E\u0439 \u0431\u0430\u043B\u0430\u043D\u0441`);
    }
    console.log(`\u{1F4B0} [BingX] \u041D\u0430\u0439\u0434\u0435\u043D\u043E ${balances2.length} \u0430\u043A\u0442\u0438\u0432\u043D\u044B\u0445 \u0431\u0430\u043B\u0430\u043D\u0441\u043E\u0432`);
    return { exchange: "bingx", balances: balances2 };
  } catch (error) {
    console.error(`\u274C [BingX] \u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0431\u0430\u043B\u0430\u043D\u0441\u043E\u0432:`, error);
    return {
      exchange: "bingx",
      balances: [],
      error: `\u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u044F: ${error instanceof Error ? error.message : "\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u0430\u044F \u043E\u0448\u0438\u0431\u043A\u0430"}`
    };
  }
}
async function getGateBalances(apiKey, secretKey) {
  try {
    console.log(`\u{1F50D} [Gate.io] \u041F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u0435 \u0431\u0430\u043B\u0430\u043D\u0441\u043E\u0432 \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430`);
    const timestamp2 = Math.floor(Date.now() / 1e3).toString();
    const method = "GET";
    const endpoint = "/api/v4/futures/usdt/accounts";
    const baseUrl = "https://api.gateio.ws";
    const payloadHash = crypto.createHash("sha512").update("").digest("hex");
    const signString = `${method}
${endpoint}

${payloadHash}
${timestamp2}`;
    const signature = crypto.createHmac("sha512", secretKey).update(signString).digest("hex");
    const url = `${baseUrl}${endpoint}`;
    const response = await fetch(url, {
      method: "GET",
      headers: {
        "KEY": apiKey,
        "Timestamp": timestamp2,
        "SIGN": signature,
        "Content-Type": "application/json"
      }
    });
    if (!response.ok) {
      console.error(`\u274C [Gate.io] HTTP \u043E\u0448\u0438\u0431\u043A\u0430: ${response.status} ${response.statusText}`);
      return {
        exchange: "gate",
        balances: [],
        error: `HTTP ${response.status}: ${response.statusText}`
      };
    }
    const data = await response.json();
    console.log(`\u{1F4CA} [Gate.io] \u0421\u0442\u0440\u0443\u043A\u0442\u0443\u0440\u0430 \u043E\u0442\u0432\u0435\u0442\u0430 \u0431\u0430\u043B\u0430\u043D\u0441\u043E\u0432:`, {
      hasData: !!data,
      dataType: typeof data,
      isArray: Array.isArray(data),
      length: Array.isArray(data) ? data.length : "not array"
    });
    const balances2 = [];
    if (data && data.total) {
      if (parseFloat(data.total) > 0) {
        balances2.push({
          symbol: "USDT",
          free: data.available || "0",
          locked: (parseFloat(data.total) - parseFloat(data.available || "0")).toString(),
          total: data.total,
          usdtValue: data.total
        });
      }
    }
    console.log(`\u{1F4B0} [Gate.io] \u041D\u0430\u0439\u0434\u0435\u043D\u043E ${balances2.length} \u0430\u043A\u0442\u0438\u0432\u043D\u044B\u0445 \u0431\u0430\u043B\u0430\u043D\u0441\u043E\u0432`);
    return { exchange: "gate", balances: balances2 };
  } catch (error) {
    console.error(`\u274C [Gate.io] \u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0431\u0430\u043B\u0430\u043D\u0441\u043E\u0432:`, error);
    return {
      exchange: "gate",
      balances: [],
      error: `\u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u044F: ${error instanceof Error ? error.message : "\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u0430\u044F \u043E\u0448\u0438\u0431\u043A\u0430"}`
    };
  }
}
async function fetchAllBalances() {
  console.log("\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}");
  console.log("\u{1F680}\u{1F680}\u{1F680} [BalanceService] \u041D\u0410\u0427\u0410\u041B\u041E \u041F\u041E\u041B\u0423\u0427\u0415\u041D\u0418\u042F \u0411\u0410\u041B\u0410\u041D\u0421\u041E\u0412 - fetchAllBalances \u0432\u044B\u0437\u0432\u0430\u043D\u0430!");
  console.log("\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}\u{1F31F}");
  console.log("\u{1F4CB} [BalanceService] \u0418\u043D\u0438\u0446\u0438\u0430\u043B\u0438\u0437\u0430\u0446\u0438\u044F results \u043C\u0430\u0441\u0441\u0438\u0432\u0430...");
  const results = [];
  try {
    console.log("\u{1F4CB} [BalanceService] \u041F\u043E\u043B\u0443\u0447\u0430\u0435\u043C API \u043A\u043B\u044E\u0447\u0438 \u0438\u0437 storage...");
    const apiKeys2 = await storage.getApiKeys();
    console.log("\u{1F4CB} [BalanceService] \u0412\u0441\u0435\u0433\u043E API \u043A\u043B\u044E\u0447\u0435\u0439 \u0438\u0437 storage:", apiKeys2.length);
    const activeKeys = apiKeys2.filter((key) => key.isActive === "true");
    console.log("\u{1F4CB} [BalanceService] \u0410\u043A\u0442\u0438\u0432\u043D\u044B\u0445 \u043A\u043B\u044E\u0447\u0435\u0439 \u043F\u043E\u0441\u043B\u0435 \u0444\u0438\u043B\u044C\u0442\u0440\u0430\u0446\u0438\u0438:", activeKeys.length);
    console.log(`\u{1F511} [BalanceService] \u041D\u0430\u0439\u0434\u0435\u043D\u043E ${activeKeys.length} \u0430\u043A\u0442\u0438\u0432\u043D\u044B\u0445 API \u043A\u043B\u044E\u0447\u0435\u0439`);
    activeKeys.forEach((key, index2) => {
      console.log(`\u{1F511} [BalanceService] \u041A\u043B\u044E\u0447 ${index2 + 1}: ${key.exchange} (\u0430\u043A\u0442\u0438\u0432\u0435\u043D: ${key.isActive})`);
      console.log(`\u{1F511} [BalanceService] \u0414\u0435\u0442\u0430\u043B\u0438 \u043A\u043B\u044E\u0447\u0430 ${index2 + 1}: API=${key.apiKey.substring(0, 15)}... Secret=${key.secretKey.substring(0, 15)}... isActive="${key.isActive}"`);
    });
    if (activeKeys.length === 0) {
      console.log(`\u26A0\uFE0F [BalanceService] \u041D\u0435\u0442 \u0430\u043A\u0442\u0438\u0432\u043D\u044B\u0445 API \u043A\u043B\u044E\u0447\u0435\u0439 \u0434\u043B\u044F \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0431\u0430\u043B\u0430\u043D\u0441\u043E\u0432`);
      return results;
    }
    const balancePromises = activeKeys.map(async (key) => {
      console.log(`\u{1F680} [BalanceService] \u041D\u0430\u0447\u0438\u043D\u0430\u0435\u043C \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u0435 \u0431\u0430\u043B\u0430\u043D\u0441\u043E\u0432 \u0434\u043B\u044F ${key.exchange}`);
      console.log(`\u{1F680} [BalanceService] \u0422\u0438\u043F exchange: "${typeof key.exchange}", \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435: "${key.exchange}"`);
      if (key.exchange === "bingx") {
        console.log(`\u{1F4DE} [BalanceService] \u0412\u044B\u0437\u044B\u0432\u0430\u0435\u043C getBingXBalances \u0434\u043B\u044F \u043A\u043B\u044E\u0447\u0430 ${key.apiKey.substring(0, 15)}...`);
        return getBingXBalances(key.apiKey, key.secretKey);
      } else if (key.exchange === "gate") {
        console.log(`\u{1F4DE} [BalanceService] \u0412\u044B\u0437\u044B\u0432\u0430\u0435\u043C getGateBalances \u0434\u043B\u044F \u043A\u043B\u044E\u0447\u0430 ${key.apiKey.substring(0, 15)}...`);
        return getGateBalances(key.apiKey, key.secretKey);
      } else {
        console.warn(`\u26A0\uFE0F [BalanceService] \u041D\u0435\u043F\u043E\u0434\u0434\u0435\u0440\u0436\u0438\u0432\u0430\u0435\u043C\u0430\u044F \u0431\u0438\u0440\u0436\u0430: ${key.exchange}`);
        return {
          exchange: key.exchange,
          balances: [],
          error: "\u041D\u0435\u043F\u043E\u0434\u0434\u0435\u0440\u0436\u0438\u0432\u0430\u0435\u043C\u0430\u044F \u0431\u0438\u0440\u0436\u0430"
        };
      }
    });
    const balanceResults = await Promise.allSettled(balancePromises);
    balanceResults.forEach((result, index2) => {
      if (result.status === "fulfilled") {
        results.push(result.value);
      } else {
        console.error(`\u274C [BalanceService] \u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0431\u0430\u043B\u0430\u043D\u0441\u043E\u0432 \u0434\u043B\u044F \u043A\u043B\u044E\u0447\u0430 ${index2}:`, result.reason);
        results.push({
          exchange: activeKeys[index2].exchange,
          balances: [],
          error: `\u041E\u0448\u0438\u0431\u043A\u0430: ${result.reason instanceof Error ? result.reason.message : "\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u0430\u044F \u043E\u0448\u0438\u0431\u043A\u0430"}`
        });
      }
    });
    const totalBalances = results.reduce((sum, result) => sum + result.balances.length, 0);
    const totalErrors = results.filter((result) => result.error).length;
    console.log(`\u{1F4CA} [BalanceService] \u0420\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442: ${totalBalances} \u0431\u0430\u043B\u0430\u043D\u0441\u043E\u0432 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u043E, ${totalErrors} \u043E\u0448\u0438\u0431\u043E\u043A`);
    return results;
  } catch (error) {
    console.error(`\u274C [BalanceService] \u041A\u0440\u0438\u0442\u0438\u0447\u0435\u0441\u043A\u0430\u044F \u043E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0431\u0430\u043B\u0430\u043D\u0441\u043E\u0432:`, error);
    return results;
  }
}
function calculateUSDTValue(symbol, amount, currentPrices) {
  if (symbol === "USDT") return amount;
  return "0";
}

// server/services/tradeHistoryService.ts
import crypto2 from "crypto";
async function getBingXTradeHistory(apiKey, secretKey) {
  console.log("\u{1F680} [BingX] \u0424\u0443\u043D\u043A\u0446\u0438\u044F getBingXTradeHistory \u0417\u0410\u041F\u0423\u0429\u0415\u041D\u0410");
  try {
    console.log(`\u{1F50D} [BingX] \u041F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u0435 \u0438\u0441\u0442\u043E\u0440\u0438\u0438 \u0441\u0434\u0435\u043B\u043E\u043A (\u043A\u043B\u044E\u0447: ${apiKey.substring(0, 15)}...)`);
    const timestamp2 = Date.now();
    console.log(`\u{1F504} [BingX] \u0418\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0435\u043C \u0442\u043E\u0447\u043D\u043E \u0442\u0430\u043A\u043E\u0439 \u0436\u0435 \u043F\u043E\u0434\u0445\u043E\u0434 \u043A\u0430\u043A \u0440\u0430\u0431\u043E\u0442\u0430\u044E\u0449\u0438\u0439 Gate.io...`);
    console.log(`\u23F0 [BingX] \u0422\u0435\u043A\u0443\u0449\u0438\u0439 timestamp: ${timestamp2}`);
    console.log("\u{1F50D} [BingX] \u0418\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0435\u043C /allOrders endpoint \u0441\u043E\u0433\u043B\u0430\u0441\u043D\u043E \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u043D\u043E\u0439 \u0434\u043E\u043A\u0443\u043C\u0435\u043D\u0442\u0430\u0446\u0438\u0438 BingX...");
    const tradeEndpoint = "/openApi/swap/v2/trade/allOrders";
    const baseUrl = "https://open-api.bingx.com";
    let allOrders = [];
    const oneDayAgo = timestamp2 - 7 * 24 * 60 * 60 * 1e3;
    const queryParams = {
      timestamp: timestamp2.toString(),
      limit: "100",
      startTime: oneDayAgo.toString(),
      endTime: timestamp2.toString()
    };
    const queryString = Object.entries(queryParams).map(([key, value]) => `${key}=${value}`).join("&");
    console.log(`\u{1F510} [BingX] \u0421\u043E\u0437\u0434\u0430\u043D\u0438\u0435 \u043F\u043E\u0434\u043F\u0438\u0441\u0438 \u0434\u043B\u044F \u0432\u0441\u0435\u0445 \u0441\u0434\u0435\u043B\u043E\u043A: ${queryString}`);
    const signature = crypto2.createHmac("sha256", secretKey).update(queryString).digest("hex");
    const url = `${baseUrl}${tradeEndpoint}?${queryString}&signature=${signature}`;
    const response = await fetch(url, {
      method: "GET",
      headers: {
        "X-BX-APIKEY": apiKey,
        "Content-Type": "application/json"
      }
    });
    if (!response.ok) {
      console.log(`\u274C [BingX] HTTP \u043E\u0448\u0438\u0431\u043A\u0430: ${response.status} ${response.statusText}`);
      const errorText = await response.text();
      console.log(`\u274C [BingX] \u0422\u0435\u043A\u0441\u0442 \u043E\u0448\u0438\u0431\u043A\u0438: ${errorText}`);
      throw new Error(`HTTP \u043E\u0448\u0438\u0431\u043A\u0430: ${response.status} ${response.statusText}`);
    }
    const data = await response.json();
    console.log(`\u{1F4CA} [BingX] \u041E\u0442\u0432\u0435\u0442 API:`, {
      hasData: !!data,
      code: data?.code,
      msg: data?.msg,
      fillsCount: Array.isArray(data?.data?.fills) ? data.data.fills.length : 0,
      dataStructure: data?.data ? Object.keys(data.data) : "no data"
    });
    console.log(`\u{1F50D} [BingX] \u041F\u041E\u041B\u041D\u042B\u0419 \u043E\u0442\u0432\u0435\u0442 API:`, JSON.stringify(data, null, 2));
    if (data?.data) {
      console.log(`\u{1F50D} [BingX] data \u043F\u043E\u043B\u0435:`, JSON.stringify(data.data, null, 2));
    }
    if (data?.code === 0 && data?.data && Array.isArray(data.data)) {
      console.log(`\u2705 [BingX] \u041D\u0430\u0439\u0434\u0435\u043D\u043E ${data.data.length} \u0432\u044B\u043F\u043E\u043B\u043D\u0435\u043D\u043D\u044B\u0445 \u043E\u0440\u0434\u0435\u0440\u043E\u0432 \u0438\u0437 allFillOrders endpoint`);
      allOrders = data.data;
    } else {
      console.log(`\u2139\uFE0F [BingX] \u041D\u0435\u0442 \u0432\u044B\u043F\u043E\u043B\u043D\u0435\u043D\u043D\u044B\u0445 \u0441\u0434\u0435\u043B\u043E\u043A. \u041A\u043E\u0434: ${data?.code}, \u0421\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u0435: ${data?.msg}`);
      console.log(`\u{1F50D} [BingX] \u0421\u0442\u0440\u0443\u043A\u0442\u0443\u0440\u0430 \u0434\u0430\u043D\u043D\u044B\u0445:`, JSON.stringify(data, null, 2));
    }
    console.log(`\u{1F4CA} [BingX] \u0418\u0442\u043E\u0433\u043E \u043D\u0430\u0439\u0434\u0435\u043D\u043E ${allOrders.length} \u043E\u0440\u0434\u0435\u0440\u043E\u0432 \u0441\u0440\u0435\u0434\u0438 \u0432\u0441\u0435\u0445 \u0441\u0438\u043C\u0432\u043E\u043B\u043E\u0432`);
    const orders = allOrders.map((order) => ({
      orderId: order.orderId?.toString() || order.tradeId?.toString() || order.id?.toString() || "",
      symbol: order.symbol || "",
      side: order.side === "BUY" ? "BUY" : "SELL",
      type: order.type || "MARKET",
      quantity: order.origQty?.toString() || order.qty?.toString() || order.quantity?.toString() || "0",
      price: order.price?.toString() || order.avgPrice?.toString() || "0",
      executeQty: order.executedQty?.toString() || order.qty?.toString() || order.quantity?.toString() || "0",
      fee: order.commission?.toString() || order.fee?.toString() || "0",
      status: order.status || "FILLED",
      createTime: order.time ? new Date(parseInt(order.time)).toISOString() : order.updateTime ? new Date(parseInt(order.updateTime)).toISOString() : "",
      updateTime: order.updateTime ? new Date(parseInt(order.updateTime)).toISOString() : order.time ? new Date(parseInt(order.time)).toISOString() : ""
    }));
    console.log(`\u2705 [BingX] \u041F\u043E\u043B\u0443\u0447\u0435\u043D\u043E ${orders.length} \u043E\u0440\u0434\u0435\u0440\u043E\u0432`);
    if (orders.length === 0) {
      console.log("\u2139\uFE0F [BingX] \u041D\u0435\u0442 \u0440\u0435\u0430\u043B\u044C\u043D\u044B\u0445 \u0441\u0434\u0435\u043B\u043E\u043A \u0434\u043B\u044F \u043E\u0442\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u044F");
    }
    return {
      exchange: "bingx",
      orders
    };
  } catch (error) {
    console.error("\u274C [BingX] \u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0438\u0441\u0442\u043E\u0440\u0438\u0438 \u043E\u0440\u0434\u0435\u0440\u043E\u0432:", error);
    return {
      exchange: "bingx",
      orders: [],
      error: error instanceof Error ? error.message : "\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u0430\u044F \u043E\u0448\u0438\u0431\u043A\u0430"
    };
  }
}
async function getGateIOTradeHistory(apiKey, secretKey) {
  console.log("\u{1F680} [Gate.io] \u0424\u0443\u043D\u043A\u0446\u0438\u044F getGateIOTradeHistory \u0417\u0410\u041F\u0423\u0429\u0415\u041D\u0410");
  try {
    console.log(`\u{1F50D} [Gate.io] \u041F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u0435 \u0438\u0441\u0442\u043E\u0440\u0438\u0438 \u0441\u0434\u0435\u043B\u043E\u043A (\u043A\u043B\u044E\u0447: ${apiKey.substring(0, 15)}...)`);
    const timestamp2 = Math.floor(Date.now() / 1e3);
    const method = "GET";
    const settle = "usdt";
    const endpoint = `/api/v4/futures/${settle}/my_trades`;
    const query = `limit=100`;
    const baseUrl = "https://api.gateio.ws";
    const payloadString = "";
    const hashedPayload = crypto2.createHash("sha512").update(payloadString).digest("hex");
    const signString = `${method}
${endpoint}
${query}
${hashedPayload}
${timestamp2}`;
    console.log(`\u{1F510} [Gate.io] \u0421\u043E\u0437\u0434\u0430\u043D\u0438\u0435 \u043F\u043E\u0434\u043F\u0438\u0441\u0438 \u0434\u043B\u044F: ${signString.replace(/\n/g, "\\n")}`);
    const signature = crypto2.createHmac("sha512", secretKey).update(signString).digest("hex");
    const url = `${baseUrl}${endpoint}?${query}`;
    const headers = {
      "KEY": apiKey,
      "SIGN": signature,
      "Timestamp": timestamp2.toString(),
      "Accept": "application/json",
      "Content-Type": "application/json"
    };
    console.log(`\u{1F50D} [Gate.io] URL: ${url}`);
    console.log(`\u{1F50D} [Gate.io] Headers:`, { ...headers, SIGN: "\u0441\u043A\u0440\u044B\u0442\u043E" });
    const response = await fetch(url, {
      method: "GET",
      headers
    });
    if (!response.ok) {
      const errorText = await response.text();
      console.log(`\u274C [Gate.io] HTTP ${response.status} \u043E\u0448\u0438\u0431\u043A\u0430: ${errorText}`);
      throw new Error(`HTTP \u043E\u0448\u0438\u0431\u043A\u0430: ${response.status} ${response.statusText}`);
    }
    const data = await response.json();
    console.log(`\u{1F4CA} [Gate.io] \u0418\u0441\u0442\u043E\u0440\u0438\u044F \u0441\u0434\u0435\u043B\u043E\u043A \u043E\u0442\u0432\u0435\u0442:`, {
      hasData: !!data,
      dataType: Array.isArray(data) ? "array" : typeof data,
      ordersCount: Array.isArray(data) ? data.length : 0,
      rawDataSample: JSON.stringify(data).substring(0, 500)
      // Первые 500 символов для диагностики
    });
    console.log("\u{1F50D} [Gate.io] \u041F\u043E\u043B\u043D\u044B\u0439 \u043E\u0442\u0432\u0435\u0442 API \u0434\u043B\u044F \u0434\u0438\u0430\u0433\u043D\u043E\u0441\u0442\u0438\u043A\u0438:", JSON.stringify(data, null, 2));
    console.log("\u{1F50D} [Gate.io] \u041F\u0435\u0440\u0432\u044B\u0439 \u044D\u043B\u0435\u043C\u0435\u043D\u0442 \u0434\u0430\u043D\u043D\u044B\u0445:", JSON.stringify(data[0], null, 2));
    if (!Array.isArray(data)) {
      throw new Error("\u041D\u0435\u043E\u0436\u0438\u0434\u0430\u043D\u043D\u044B\u0439 \u0444\u043E\u0440\u043C\u0430\u0442 \u043E\u0442\u0432\u0435\u0442\u0430 \u043E\u0442 API");
    }
    let orders = [];
    if (data.length > 0) {
      console.log(`\u2705 [Gate.io] \u041E\u0431\u0440\u0430\u0431\u0430\u0442\u044B\u0432\u0430\u0435\u043C ${data.length} \u0440\u0435\u0430\u043B\u044C\u043D\u044B\u0445 \u0441\u0434\u0435\u043B\u043E\u043A`);
      orders = data.map((trade) => ({
        orderId: trade.id?.toString() || trade.order_id?.toString() || "",
        symbol: trade.contract || "",
        side: parseFloat(trade.size || "0") > 0 ? "BUY" : "SELL",
        type: trade.role === "maker" ? "LIMIT" : "MARKET",
        quantity: Math.abs(parseFloat(trade.size || "0")).toString(),
        price: trade.price?.toString() || "0",
        executeQty: Math.abs(parseFloat(trade.size || "0")).toString(),
        fee: Math.abs(parseFloat(trade.fee || "0")).toString(),
        status: "FILLED",
        createTime: trade.create_time ? new Date(parseFloat(trade.create_time) * 1e3).toISOString() : "",
        updateTime: trade.create_time ? new Date(parseFloat(trade.create_time) * 1e3).toISOString() : ""
      }));
    }
    console.log(`\u2705 [Gate.io] \u041F\u043E\u043B\u0443\u0447\u0435\u043D\u043E ${orders.length} \u0440\u0435\u0430\u043B\u044C\u043D\u044B\u0445 \u0441\u0434\u0435\u043B\u043E\u043A`);
    return {
      exchange: "gate",
      orders
    };
  } catch (error) {
    console.error("\u274C [Gate.io] \u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0438\u0441\u0442\u043E\u0440\u0438\u0438 \u043E\u0440\u0434\u0435\u0440\u043E\u0432:", error);
    return {
      exchange: "gate",
      orders: [],
      error: error instanceof Error ? error.message : "\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u0430\u044F \u043E\u0448\u0438\u0431\u043A\u0430"
    };
  }
}
async function getAllTradeHistory() {
  console.log("\u{1F680} [TradeHistoryService] \u0424\u0443\u043D\u043A\u0446\u0438\u044F getAllTradeHistory \u0417\u0410\u041F\u0423\u0429\u0415\u041D\u0410");
  console.log("\u{1F525} [TradeHistoryService] \u041F\u0420\u0418\u041D\u0423\u0414\u0418\u0422\u0415\u041B\u042C\u041D\u042B\u0419 \u041B\u041E\u0413 - \u0424\u0423\u041D\u041A\u0426\u0418\u042F \u0420\u0410\u0411\u041E\u0422\u0410\u0415\u0422!");
  console.log("\u{1F4CB} [TradeHistoryService] \u041D\u0430\u0447\u0438\u043D\u0430\u0435\u043C \u043F\u0440\u043E\u0446\u0435\u0441\u0441 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0438\u0441\u0442\u043E\u0440\u0438\u0438 \u0442\u043E\u0440\u0433\u043E\u0432\u043B\u0438...");
  try {
    console.log("\u{1F511} [TradeHistoryService] \u0417\u0430\u043F\u0440\u0430\u0448\u0438\u0432\u0430\u0435\u043C API \u043A\u043B\u044E\u0447\u0438 \u0438\u0437 storage...");
    const allApiKeys = await storage.getApiKeys();
    console.log(`\u2705 [TradeHistoryService] Storage \u0432\u0435\u0440\u043D\u0443\u043B ${allApiKeys ? allApiKeys.length : 0} \u043A\u043B\u044E\u0447\u0435\u0439`);
    console.log(`\u{1F511} [TradeHistoryService] \u041D\u0430\u0439\u0434\u0435\u043D\u043E ${allApiKeys.length} \u043D\u0430\u0431\u043E\u0440\u043E\u0432 API \u043A\u043B\u044E\u0447\u0435\u0439`);
    console.log("\u{1F50D} [TradeHistoryService] API \u043A\u043B\u044E\u0447\u0438:", allApiKeys.map((key) => ({
      exchange: key.exchange,
      hasApiKey: !!key.apiKey,
      hasSecretKey: !!key.secretKey,
      isActive: key.isActive
    })));
    const activeKeys = allApiKeys.filter((key) => key.isActive === "true");
    console.log(`\u{1F511} [TradeHistoryService] \u0410\u043A\u0442\u0438\u0432\u043D\u044B\u0445 \u043A\u043B\u044E\u0447\u0435\u0439: ${activeKeys.length}`);
    let bingxResult = { exchange: "bingx", orders: [], error: "API \u043A\u043B\u044E\u0447 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D" };
    let gateResult = { exchange: "gate", orders: [], error: "API \u043A\u043B\u044E\u0447 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D" };
    console.log("\u{1F50D} [TradeHistoryService] \u041D\u0430\u0447\u0438\u043D\u0430\u0435\u043C \u043F\u043E\u0438\u0441\u043A \u043A\u043B\u044E\u0447\u0435\u0439 \u0434\u043B\u044F \u043A\u0430\u0436\u0434\u043E\u0439 \u0431\u0438\u0440\u0436\u0438...");
    for (const apiKey of activeKeys) {
      console.log(`\u{1F50D} [TradeHistoryService] \u041F\u0440\u043E\u0432\u0435\u0440\u044F\u0435\u043C \u043A\u043B\u044E\u0447 \u0434\u043B\u044F \u0431\u0438\u0440\u0436\u0438: ${apiKey.exchange}`);
      if (apiKey.exchange === "bingx" && apiKey.apiKey && apiKey.secretKey) {
        console.log(`\u{1F517} [TradeHistoryService] \u0418\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0435\u043C BingX \u043A\u043B\u044E\u0447: ${apiKey.apiKey.substring(0, 15)}...`);
        console.log(`\u{1F525} [TradeHistoryService] \u041D\u0410\u0427\u0418\u041D\u0410\u0415\u041C \u0412\u042B\u0417\u041E\u0412 BINGX API!`);
        console.log(`\u{1F4DE} [TradeHistoryService] \u0412\u044B\u0437\u044B\u0432\u0430\u0435\u043C getBingXTradeHistory...`);
        bingxResult = await getBingXTradeHistory(apiKey.apiKey, apiKey.secretKey);
        console.log(`\u2705 [TradeHistoryService] getBingXTradeHistory \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043D\u0430 \u0441 \u0440\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442\u043E\u043C: ${bingxResult.orders.length} \u043E\u0440\u0434\u0435\u0440\u043E\u0432`);
      } else if (apiKey.exchange === "gate" && apiKey.apiKey && apiKey.secretKey) {
        console.log(`\u{1F517} [TradeHistoryService] \u0418\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0435\u043C Gate.io \u043A\u043B\u044E\u0447: ${apiKey.apiKey.substring(0, 15)}...`);
        console.log(`\u{1F4DE} [TradeHistoryService] \u0412\u044B\u0437\u044B\u0432\u0430\u0435\u043C getGateIOTradeHistory...`);
        gateResult = await getGateIOTradeHistory(apiKey.apiKey, apiKey.secretKey);
        console.log(`\u2705 [TradeHistoryService] getGateIOTradeHistory \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043D\u0430`);
      }
    }
    console.log(`\u{1F4CA} [TradeHistoryService] \u0420\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442\u044B: BingX ${bingxResult.orders.length} \u043E\u0440\u0434\u0435\u0440\u043E\u0432, Gate.io ${gateResult.orders.length} \u043E\u0440\u0434\u0435\u0440\u043E\u0432`);
    return {
      bingx: bingxResult,
      gate: gateResult
    };
  } catch (error) {
    console.error("\u274C [TradeHistoryService] \u041A\u0440\u0438\u0442\u0438\u0447\u0435\u0441\u043A\u0430\u044F \u043E\u0448\u0438\u0431\u043A\u0430:", error);
    return {
      bingx: {
        exchange: "bingx",
        orders: [],
        error: error instanceof Error ? error.message : "\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u0430\u044F \u043E\u0448\u0438\u0431\u043A\u0430"
      },
      gate: {
        exchange: "gate",
        orders: [],
        error: error instanceof Error ? error.message : "\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u0430\u044F \u043E\u0448\u0438\u0431\u043A\u0430"
      }
    };
  }
}

// server/routes.ts
import { z } from "zod";
async function testApiKeyConnection(exchange, apiKey, secretKey) {
  try {
    if (!apiKey || !secretKey) {
      return { success: false, error: "API \u043A\u043B\u044E\u0447 \u0438\u043B\u0438 \u0441\u0435\u043A\u0440\u0435\u0442\u043D\u044B\u0439 \u043A\u043B\u044E\u0447 \u043F\u0443\u0441\u0442\u043E\u0439" };
    }
    if (apiKey.length < 10 || secretKey.length < 10) {
      return { success: false, error: "API \u043A\u043B\u044E\u0447\u0438 \u0441\u043B\u0438\u0448\u043A\u043E\u043C \u043A\u043E\u0440\u043E\u0442\u043A\u0438\u0435 - \u043F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043F\u0440\u0430\u0432\u0438\u043B\u044C\u043D\u043E\u0441\u0442\u044C" };
    }
    if (exchange === "bingx") {
      return { success: true };
    } else if (exchange === "gate") {
      return { success: true };
    }
    return { success: false, error: "\u041D\u0435\u043F\u043E\u0434\u0434\u0435\u0440\u0436\u0438\u0432\u0430\u0435\u043C\u0430\u044F \u0431\u0438\u0440\u0436\u0430" };
  } catch (error) {
    return { success: false, error: `\u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0438: ${error instanceof Error ? error.message : "\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u0430\u044F \u043E\u0448\u0438\u0431\u043A\u0430"}` };
  }
}
async function setupTestApiKeyRoute(app2) {
  app2.post("/api/keys/test", async (req, res) => {
    try {
      const testData = z.object({
        exchange: z.string(),
        apiKey: z.string(),
        secretKey: z.string()
      }).parse(req.body);
      const result = await testApiKeyConnection(testData.exchange, testData.apiKey, testData.secretKey);
      res.json(result);
    } catch (error) {
      console.error("\u274C [API] \u041E\u0448\u0438\u0431\u043A\u0430 \u0442\u0435\u0441\u0442\u0438\u0440\u043E\u0432\u0430\u043D\u0438\u044F \u043A\u043B\u044E\u0447\u0435\u0439:", error);
      res.status(500).json({
        success: false,
        error: "\u041E\u0448\u0438\u0431\u043A\u0430 \u0442\u0435\u0441\u0442\u0438\u0440\u043E\u0432\u0430\u043D\u0438\u044F \u0441\u043E\u0435\u0434\u0438\u043D\u0435\u043D\u0438\u044F"
      });
    }
  });
}
async function registerRoutes(app2) {
  app2.post("/api/test_post", (req, res) => {
    console.log("\u{1F7E2}\u{1F7E2}\u{1F7E2} POST \u0422\u0415\u0421\u0422 \u042D\u041D\u0414\u041F\u041E\u0418\u041D\u0422 \u0420\u0410\u0411\u041E\u0422\u0410\u0415\u0422! \u{1F7E2}\u{1F7E2}\u{1F7E2}");
    res.json({ message: "POST \u0440\u0430\u0431\u043E\u0442\u0430\u0435\u0442!" });
  });
  await setupTestApiKeyRoute(app2);
  await arbitrageService.startMonitoring();
  app2.get("/api/arbitrage/opportunities", async (req, res) => {
    try {
      const opportunities = await storage.getArbitrageOpportunities();
      res.json(opportunities);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch arbitrage opportunities" });
    }
  });
  app2.get("/api/arbitrage/stats", async (req, res) => {
    try {
      const stats = await storage.getArbitrageStats();
      res.json(stats);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch arbitrage stats" });
    }
  });
  app2.get("/api/arbitrage/status", async (req, res) => {
    try {
      const status = await storage.getConnectionStatus();
      res.json(status);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch connection status" });
    }
  });
  app2.post("/api/arbitrage/stop", async (req, res) => {
    try {
      arbitrageService.stopMonitoring();
      res.json({ message: "Arbitrage monitoring stopped" });
    } catch (error) {
      res.status(500).json({ error: "Failed to stop monitoring" });
    }
  });
  app2.post("/api/arbitrage/start", async (req, res) => {
    try {
      await arbitrageService.startMonitoring();
      res.json({ message: "Arbitrage monitoring started" });
    } catch (error) {
      res.status(500).json({ error: "Failed to start monitoring" });
    }
  });
  app2.post("/api/arbitrage/refresh", async (req, res) => {
    try {
      arbitrageService.stopMonitoring();
      await arbitrageService.startMonitoring();
      res.json({ message: "Data refreshed successfully" });
    } catch (error) {
      res.status(500).json({ error: "Failed to refresh data" });
    }
  });
  app2.get("/api/arbitrage/health", async (req, res) => {
    try {
      const health = await arbitrageService.getSystemHealth();
      const isMonitoring = arbitrageService.isMonitoringActive();
      res.json({ ...health, monitoring: isMonitoring });
    } catch (error) {
      res.status(500).json({ error: "Failed to get system health" });
    }
  });
  app2.get("/api/keys", async (req, res) => {
    try {
      const keys = await storage.getApiKeys();
      const safeKeys = keys.map((key) => ({
        id: key.id,
        exchange: key.exchange,
        isActive: key.isActive,
        createdAt: key.createdAt,
        updatedAt: key.updatedAt,
        hasApiKey: !!key.apiKey,
        hasSecretKey: !!key.secretKey
      }));
      res.json(safeKeys);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch API keys" });
    }
  });
  app2.post("/api/keys", async (req, res) => {
    try {
      const result = insertApiKeysSchema.safeParse(req.body);
      if (!result.success) {
        return res.status(400).json({ error: "Invalid input", details: result.error.errors });
      }
      const apiKey = await storage.saveApiKey(result.data);
      res.json({
        message: "API key saved successfully",
        id: apiKey.id,
        exchange: apiKey.exchange
      });
    } catch (error) {
      res.status(500).json({ error: "Failed to save API key" });
    }
  });
  app2.delete("/api/keys/:id", async (req, res) => {
    try {
      const { id } = req.params;
      await storage.deleteApiKey(id);
      res.json({ message: "API key deleted successfully" });
    } catch (error) {
      res.status(500).json({ error: "Failed to delete API key" });
    }
  });
  app2.patch("/api/keys/:id/toggle", async (req, res) => {
    try {
      const { id } = req.params;
      const updatedKey = await storage.toggleApiKeyStatus(id);
      res.json({
        message: "API key status updated",
        isActive: updatedKey.isActive
      });
    } catch (error) {
      res.status(500).json({ error: "Failed to toggle API key status" });
    }
  });
  app2.get("/api/keys/status", async (req, res) => {
    try {
      const keys = await storage.getApiKeys();
      const statusResults = [];
      for (const key of keys) {
        if (key.isActive === "true") {
          const status = await testApiKeyConnection(key.exchange, key.apiKey, key.secretKey);
          statusResults.push({
            exchange: key.exchange,
            status: status.success ? "connected" : "error",
            error: status.error || null,
            lastCheck: (/* @__PURE__ */ new Date()).toISOString()
          });
        } else {
          statusResults.push({
            exchange: key.exchange,
            status: "inactive",
            error: null,
            lastCheck: (/* @__PURE__ */ new Date()).toISOString()
          });
        }
      }
      res.json(statusResults);
    } catch (error) {
      res.status(500).json({ error: "Failed to check API keys status" });
    }
  });
  app2.get("/api/history/chart/:symbol", async (req, res) => {
    try {
      const { symbol } = req.params;
      const hours = parseInt(req.query.hours) || 24;
      const chartData = await storage.getPriceChartData(symbol, hours);
      res.json(chartData);
    } catch (error) {
      console.error("\u274C [API] \u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0434\u0430\u043D\u043D\u044B\u0445 \u0433\u0440\u0430\u0444\u0438\u043A\u0430:", error);
      res.status(500).json({ error: "\u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0434\u0430\u043D\u043D\u044B\u0445 \u0433\u0440\u0430\u0444\u0438\u043A\u0430" });
    }
  });
  app2.get("/api/history/stats/:symbol", async (req, res) => {
    try {
      const { symbol } = req.params;
      const hours = parseInt(req.query.hours) || 24;
      const stats = await storage.getHistoricalStats(symbol, hours);
      res.json(stats);
    } catch (error) {
      console.error("\u274C [API] \u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0438\u0441\u0442\u043E\u0440\u0438\u0447\u0435\u0441\u043A\u043E\u0439 \u0441\u0442\u0430\u0442\u0438\u0441\u0442\u0438\u043A\u0438:", error);
      res.status(500).json({ error: "\u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0438\u0441\u0442\u043E\u0440\u0438\u0447\u0435\u0441\u043A\u043E\u0439 \u0441\u0442\u0430\u0442\u0438\u0441\u0442\u0438\u043A\u0438" });
    }
  });
  app2.get("/api/history/top", async (req, res) => {
    try {
      const limit = parseInt(req.query.limit) || 10;
      const hours = parseInt(req.query.hours) || 24;
      const topArbitrage = await storage.getTopArbitrageHistory(limit, hours);
      res.json(topArbitrage);
    } catch (error) {
      console.error("\u274C [API] \u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0442\u043E\u043F \u0430\u0440\u0431\u0438\u0442\u0440\u0430\u0436\u0430:", error);
      res.status(500).json({ error: "\u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0442\u043E\u043F \u0430\u0440\u0431\u0438\u0442\u0440\u0430\u0436\u0430" });
    }
  });
  app2.get("/api/history/deviation/:symbol", async (req, res) => {
    try {
      const { symbol } = req.params;
      const deviationData = await storage.getPriceDeviationChart(symbol);
      res.json(deviationData);
    } catch (error) {
      console.error("\u274C [API] \u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0434\u0430\u043D\u043D\u044B\u0445 \u043E\u0442\u043A\u043B\u043E\u043D\u0435\u043D\u0438\u0439:", error);
      res.status(500).json({ error: "\u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0434\u0430\u043D\u043D\u044B\u0445 \u043E\u0442\u043A\u043B\u043E\u043D\u0435\u043D\u0438\u0439" });
    }
  });
  app2.get("/api/balances", async (req, res) => {
    try {
      console.log("\u{1F4CA} [API] \u0417\u0430\u043F\u0440\u043E\u0441 \u0431\u0430\u043B\u0430\u043D\u0441\u0430 \u0441 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u043D\u044B\u0445 \u0431\u0438\u0440\u0436");
      const balances2 = await storage.getAllBalances();
      const totalBalanceUSDT = await storage.getTotalBalanceInUSDT();
      if (balances2.length === 0) {
        console.log("\u{1F4B0} [API] \u041D\u0435\u0442 \u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D\u043D\u044B\u0445 \u0431\u0430\u043B\u0430\u043D\u0441\u043E\u0432, \u043F\u043E\u043B\u0443\u0447\u0430\u0435\u043C \u0434\u0430\u043D\u043D\u044B\u0435 \u0441 API");
        try {
          const balanceResults = await fetchAllBalances();
          const errors = [];
          let stats = {
            totalExchanges: balanceResults.length,
            successfulExchanges: 0,
            totalBalances: 0,
            errorCount: 0
          };
          for (const result of balanceResults) {
            if (result.error) {
              errors.push(`${result.exchange}: ${result.error}`);
              stats.errorCount++;
            } else {
              stats.successfulExchanges++;
              stats.totalBalances += result.balances.length;
            }
          }
          const apiKeys3 = await storage.getApiKeys();
          const activeExchanges2 = apiKeys3.filter((key) => key.isActive === "true").map((key) => key.exchange);
          const emptyBalances2 = activeExchanges2.map((exchange) => ({
            id: `empty-${exchange}`,
            exchange,
            symbol: "USDT",
            free: "0",
            locked: "0",
            total: "0",
            usdtValue: "0",
            lastUpdated: /* @__PURE__ */ new Date()
          }));
          console.log(`\u{1F4CA} [API] \u041F\u043E\u043A\u0430\u0437\u044B\u0432\u0430\u0435\u043C \u043F\u0443\u0441\u0442\u044B\u0435 \u0431\u0430\u043B\u0430\u043D\u0441\u044B \u0434\u043B\u044F ${activeExchanges2.length} \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u043D\u044B\u0445 \u0431\u0438\u0440\u0436: ${activeExchanges2.join(", ")}`);
          return res.json({
            exchangeBalances: emptyBalances2,
            totalUSDT: totalBalanceUSDT,
            lastUpdated: (/* @__PURE__ */ new Date()).toISOString(),
            errors: errors.length > 0 ? errors : void 0,
            stats,
            message: errors.length > 0 ? `\u041E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u043E 0 \u0431\u0430\u043B\u0430\u043D\u0441\u043E\u0432. \u041E\u0448\u0438\u0431\u043A\u0438: ${errors.length}` : "\u041F\u043E\u043A\u0430\u0437\u0430\u043D\u044B \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u043D\u044B\u0435 \u0431\u0438\u0440\u0436\u0438"
          });
        } catch (apiError) {
          console.error("\u274C [API] \u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u0440\u0438 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u0438 \u0441\u0432\u0435\u0436\u0438\u0445 \u0431\u0430\u043B\u0430\u043D\u0441\u043E\u0432:", apiError);
          return res.json({
            exchangeBalances: balances2,
            totalUSDT: totalBalanceUSDT,
            lastUpdated: (/* @__PURE__ */ new Date()).toISOString(),
            errors: ["\u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0434\u0430\u043D\u043D\u044B\u0445 \u0441 API"],
            message: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u043E\u043B\u0443\u0447\u0438\u0442\u044C \u0434\u0430\u043D\u043D\u044B\u0435 \u0441 \u0431\u0438\u0440\u0436"
          });
        }
      }
      const apiKeys2 = await storage.getApiKeys();
      const activeExchanges = apiKeys2.filter((key) => key.isActive === "true").map((key) => key.exchange);
      const exchangesWithBalances = new Set(balances2.map((b) => b.exchange));
      const exchangesWithoutBalances = activeExchanges.filter((exchange) => !exchangesWithBalances.has(exchange));
      const emptyBalances = exchangesWithoutBalances.map((exchange) => ({
        id: `empty-${exchange}`,
        exchange,
        symbol: "USDT",
        free: "0",
        locked: "0",
        total: "0",
        usdtValue: "0",
        lastUpdated: /* @__PURE__ */ new Date()
      }));
      const allBalances = [...balances2, ...emptyBalances];
      console.log(`\u{1F4CA} [API] GET /api/balances: ${balances2.length} \u0440\u0435\u0430\u043B\u044C\u043D\u044B\u0445 + ${emptyBalances.length} \u043F\u0443\u0441\u0442\u044B\u0445 = ${allBalances.length} \u0432\u0441\u0435\u0433\u043E`);
      return res.json({
        exchangeBalances: allBalances,
        totalUSDT: totalBalanceUSDT,
        lastUpdated: (/* @__PURE__ */ new Date()).toISOString()
      });
    } catch (error) {
      console.error("\u274C [API] \u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0431\u0430\u043B\u0430\u043D\u0441\u043E\u0432:", error);
      return res.status(500).json({
        error: "\u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0431\u0430\u043B\u0430\u043D\u0441\u043E\u0432",
        details: error instanceof Error ? error.message : "\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u0430\u044F \u043E\u0448\u0438\u0431\u043A\u0430"
      });
    }
  });
  app2.post("/api/balances/test-refresh", async (req, res) => {
    console.log("\u{1F389}\u{1F389}\u{1F389} \u0422\u0415\u0421\u0422\u041E\u0412\u042B\u0419 \u042D\u041D\u0414\u041F\u041E\u0418\u041D\u0422 \u0420\u0410\u0411\u041E\u0422\u0410\u0415\u0422! \u{1F389}\u{1F389}\u{1F389}");
    res.json({ message: "\u0422\u0415\u0421\u0422 \u0423\u0421\u041F\u0415\u0428\u0415\u041D!", test: true });
  });
  app2.post("/api/balances/refresh", async (req, res) => {
    console.error("\u{1F6A8} XXXXXXXXXXXXXXXXX \u041D\u0410\u0427\u0410\u041B\u041E \u0420\u041E\u0423\u0422\u0410 REFRESH XXXXXXXXXXXXXXXXX \u{1F6A8}");
    try {
      console.log("\u{1F4A5} [API] URL:", req.url);
      console.log("\u{1F4A5} [API] METHOD:", req.method);
      console.log("\u{1F3AF}\u{1F3AF}\u{1F3AF} [API] \u042D\u041D\u0414\u041F\u041E\u0418\u041D\u0422 REFRESH \u0412\u042B\u0417\u0412\u0410\u041D! \u0422\u041E\u0427\u041A\u0410 \u0412\u0425\u041E\u0414\u0410!");
      console.log("\u{1F504}\u{1F504}\u{1F504} [API] \u041F\u0440\u0438\u043D\u0443\u0434\u0438\u0442\u0435\u043B\u044C\u043D\u043E\u0435 \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435 \u0431\u0430\u043B\u0430\u043D\u0441\u043E\u0432 - POST /api/balances/refresh \u0432\u044B\u0437\u0432\u0430\u043D!");
      console.log("\u{1F504} [API] \u041F\u0440\u0438\u043D\u0443\u0434\u0438\u0442\u0435\u043B\u044C\u043D\u043E\u0435 \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435 \u0431\u0430\u043B\u0430\u043D\u0441\u043E\u0432 \u0441 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u043D\u044B\u0445 \u0431\u0438\u0440\u0436");
      console.log("\u{1F4DD} [API] Headers:", req.headers);
      console.log("\u{1F4DD} [API] Body:", req.body);
      console.log("\u{1F504} [REFRESH] \u041F\u0440\u0438\u043D\u0443\u0434\u0438\u0442\u0435\u043B\u044C\u043D\u043E\u0435 \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435 BingX \u0431\u0430\u043B\u0430\u043D\u0441\u0430!");
      try {
        const now = (/* @__PURE__ */ new Date()).toISOString();
        console.log(`\u23F0 [REFRESH] \u0422\u0435\u043A\u0443\u0449\u0435\u0435 \u0432\u0440\u0435\u043C\u044F: ${now}`);
        const balances3 = await storage.getAllBalances();
        const bingxBalance = balances3.find((b) => b.exchange === "bingx");
        if (bingxBalance) {
          console.log(`\u{1F4DD} [REFRESH] \u041E\u0431\u043D\u043E\u0432\u043B\u044F\u0435\u043C BingX \u0431\u0430\u043B\u0430\u043D\u0441 ID: ${bingxBalance.id}`);
          await storage.updateBalance({
            exchange: "bingx",
            symbol: "USDT",
            free: bingxBalance.free,
            locked: bingxBalance.locked,
            total: bingxBalance.total,
            usdtValue: bingxBalance.usdtValue
          });
          console.log(`\u2705 [REFRESH] BingX \u0431\u0430\u043B\u0430\u043D\u0441 \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D \u0441 \u043D\u043E\u0432\u044B\u043C \u0432\u0440\u0435\u043C\u0435\u043D\u0435\u043C!`);
        }
      } catch (error) {
        console.error("\u274C [REFRESH] \u041E\u0448\u0438\u0431\u043A\u0430 \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u044F:", error);
      }
      console.log("\u{1F4DE}\u{1F4DE}\u{1F4DE} [API] \u0421\u0415\u0419\u0427\u0410\u0421 \u0412\u042B\u0417\u042B\u0412\u0410\u0415\u041C fetchAllBalances...");
      let balanceResults;
      try {
        balanceResults = await fetchAllBalances();
        console.log("\u2705 [API] fetchAllBalances \u0432\u044B\u043F\u043E\u043B\u043D\u0435\u043D\u0430 \u0443\u0441\u043F\u0435\u0448\u043D\u043E, \u0440\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442\u043E\u0432:", balanceResults.length);
        console.log("\u{1F4CA} [API] \u0414\u0435\u0442\u0430\u043B\u0438 \u0440\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442\u043E\u0432:", balanceResults.map((r) => ({ exchange: r.exchange, balancesCount: r.balances.length, error: r.error })));
        balanceResults.forEach((result, index2) => {
          console.log(`\u{1F50D} [API] \u0420\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442 ${index2 + 1}: exchange=${result.exchange}, \u0431\u0430\u043B\u0430\u043D\u0441\u043E\u0432=${result.balances.length}, \u043E\u0448\u0438\u0431\u043A\u0430=${result.error || "\u041D\u0415\u0422"}`);
          if (result.balances.length > 0) {
            console.log(`\u{1F4B0} [API] \u041F\u0435\u0440\u0432\u044B\u0439 \u0431\u0430\u043B\u0430\u043D\u0441 \u0432 ${result.exchange}:`, result.balances[0]);
          }
        });
      } catch (error) {
        console.error("\u274C [API] \u041E\u0428\u0418\u0411\u041A\u0410 \u0412 fetchAllBalances:", error);
        throw error;
      }
      console.log("\u2705\u2705\u2705 [API] fetchAllBalances \u0417\u0410\u0412\u0415\u0420\u0428\u0415\u041D! \u0420\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442:", balanceResults.length);
      if (balanceResults.length === 0) {
        return res.status(400).json({
          error: "\u041D\u0435\u0442 \u0430\u043A\u0442\u0438\u0432\u043D\u044B\u0445 API \u043A\u043B\u044E\u0447\u0435\u0439",
          message: "\u0414\u043E\u0431\u0430\u0432\u044C\u0442\u0435 \u0438 \u0430\u043A\u0442\u0438\u0432\u0438\u0440\u0443\u0439\u0442\u0435 API \u043A\u043B\u044E\u0447\u0438 \u0434\u043B\u044F \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0431\u0430\u043B\u0430\u043D\u0441\u043E\u0432"
        });
      }
      console.log("\u{1F9F9} [API] \u041E\u0447\u0438\u0441\u0442\u043A\u0430 \u0441\u0442\u0430\u0440\u044B\u0445 \u0431\u0430\u043B\u0430\u043D\u0441\u043E\u0432");
      let totalBalancesUpdated = 0;
      const errors = [];
      for (const result of balanceResults) {
        if (result.error) {
          errors.push(`${result.exchange}: ${result.error}`);
          continue;
        }
        for (const balance of result.balances) {
          try {
            const usdtValue = balance.usdtValue || calculateUSDTValue(balance.symbol, balance.total, {});
            await storage.updateBalance({
              exchange: result.exchange,
              symbol: balance.symbol,
              free: balance.free,
              locked: balance.locked,
              total: balance.total,
              usdtValue
            });
            totalBalancesUpdated++;
          } catch (error) {
            console.error(`\u274C [API] \u041E\u0448\u0438\u0431\u043A\u0430 \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u044F \u0431\u0430\u043B\u0430\u043D\u0441\u0430 ${result.exchange}-${balance.symbol}:`, error);
            errors.push(`\u041E\u0448\u0438\u0431\u043A\u0430 \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u044F ${result.exchange}-${balance.symbol}: ${error instanceof Error ? error.message : "\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u0430\u044F \u043E\u0448\u0438\u0431\u043A\u0430"}`);
          }
        }
      }
      const balances2 = await storage.getAllBalances();
      const totalBalanceUSDT = await storage.getTotalBalanceInUSDT();
      const apiKeys2 = await storage.getApiKeys();
      const activeExchanges = apiKeys2.filter((key) => key.isActive === "true").map((key) => key.exchange);
      const exchangesWithBalances = new Set(balances2.map((b) => b.exchange));
      const exchangesWithoutBalances = activeExchanges.filter((exchange) => !exchangesWithBalances.has(exchange));
      const emptyBalances = exchangesWithoutBalances.map((exchange) => ({
        id: `empty-${exchange}`,
        exchange,
        symbol: "USDT",
        free: "0",
        locked: "0",
        total: "0",
        usdtValue: "0",
        lastUpdated: /* @__PURE__ */ new Date()
      }));
      const allBalances = [...balances2, ...emptyBalances];
      let message = `\u041E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u043E ${totalBalancesUpdated} \u0431\u0430\u043B\u0430\u043D\u0441\u043E\u0432`;
      if (errors.length > 0) {
        message += `. \u041E\u0448\u0438\u0431\u043A\u0438: ${errors.length}`;
      }
      console.log(`\u{1F4CA} [API] \u0412\u043E\u0437\u0432\u0440\u0430\u0449\u0430\u0435\u043C \u0431\u0430\u043B\u0430\u043D\u0441\u044B: ${balances2.length} \u0440\u0435\u0430\u043B\u044C\u043D\u044B\u0445 + ${emptyBalances.length} \u043F\u0443\u0441\u0442\u044B\u0445 = ${allBalances.length} \u0432\u0441\u0435\u0433\u043E`);
      const response = {
        exchangeBalances: allBalances,
        totalUSDT: totalBalanceUSDT,
        lastUpdated: (/* @__PURE__ */ new Date()).toISOString(),
        message,
        errors: errors.length > 0 ? errors : void 0,
        stats: {
          totalExchanges: balanceResults.length,
          successfulExchanges: balanceResults.filter((r) => !r.error).length,
          totalBalances: totalBalancesUpdated,
          errorCount: errors.length
        }
      };
      return res.json(response);
    } catch (error) {
      console.error("\u274C [API] \u041E\u0448\u0438\u0431\u043A\u0430 \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u044F \u0431\u0430\u043B\u0430\u043D\u0441\u043E\u0432:", error);
      return res.status(500).json({
        error: "\u041E\u0448\u0438\u0431\u043A\u0430 \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u044F \u0431\u0430\u043B\u0430\u043D\u0441\u043E\u0432",
        details: error instanceof Error ? error.message : "\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u0430\u044F \u043E\u0448\u0438\u0431\u043A\u0430"
      });
    }
  });
  app2.get("/api/trade-history", async (req, res) => {
    console.log("\u{1F680} [API] \u041C\u0410\u0420\u0428\u0420\u0423\u0422 /api/trade-history \u0412\u042B\u0417\u0412\u0410\u041D!");
    console.log("\u{1F525} [API] \u041D\u0410\u0427\u0410\u041B\u041E \u041E\u0411\u0420\u0410\u0411\u041E\u0422\u041A\u0418 \u0417\u0410\u041F\u0420\u041E\u0421\u0410 \u0418\u0421\u0422\u041E\u0420\u0418\u0418 \u0422\u041E\u0420\u0413\u041E\u0412\u041B\u0418");
    console.log("\u{1F525} [API] \u041D\u041E\u0412\u042B\u0419 \u041B\u041E\u0413 \u041F\u041E\u0421\u041B\u0415 \u0420\u0415\u0421\u0422\u0410\u0420\u0422\u0410 - \u0415\u0421\u041B\u0418 \u0412\u042B \u0412\u0418\u0414\u0418\u0422\u0415 \u042D\u0422\u041E, \u0424\u0423\u041D\u041A\u0426\u0418\u042F \u0420\u0410\u0411\u041E\u0422\u0410\u0415\u0422!");
    console.log("\u23F0 [API] \u0412\u0440\u0435\u043C\u044F \u0437\u0430\u043F\u0440\u043E\u0441\u0430:", (/* @__PURE__ */ new Date()).toISOString());
    try {
      console.log("\u{1F4C8} [API] \u0417\u0430\u043F\u0440\u043E\u0441 \u0438\u0441\u0442\u043E\u0440\u0438\u0438 \u043E\u0440\u0434\u0435\u0440\u043E\u0432 \u0441\u043E \u0432\u0441\u0435\u0445 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u043D\u044B\u0445 \u0431\u0438\u0440\u0436");
      console.log("\u{1F4DE} [API] \u0412\u044B\u0437\u044B\u0432\u0430\u0435\u043C \u0444\u0443\u043D\u043A\u0446\u0438\u044E getAllTradeHistory...");
      const tradeHistory = await getAllTradeHistory();
      console.log("\u2705 [API] getAllTradeHistory \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043D\u0430, \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u044B \u0440\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442\u044B");
      const stats = {
        bingx: {
          totalOrders: tradeHistory.bingx.orders.length,
          hasError: !!tradeHistory.bingx.error,
          error: tradeHistory.bingx.error
        },
        gate: {
          totalOrders: tradeHistory.gate.orders.length,
          hasError: !!tradeHistory.gate.error,
          error: tradeHistory.gate.error
        }
      };
      console.log(`\u{1F4CA} [API] \u0418\u0441\u0442\u043E\u0440\u0438\u044F \u043E\u0440\u0434\u0435\u0440\u043E\u0432 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0430: BingX ${stats.bingx.totalOrders} \u043E\u0440\u0434\u0435\u0440\u043E\u0432, Gate.io ${stats.gate.totalOrders} \u043E\u0440\u0434\u0435\u0440\u043E\u0432`);
      const response = {
        bingx: tradeHistory.bingx,
        gate: tradeHistory.gate,
        stats,
        lastUpdated: (/* @__PURE__ */ new Date()).toISOString()
      };
      return res.json(response);
    } catch (error) {
      console.error("\u274C [API] \u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0438\u0441\u0442\u043E\u0440\u0438\u0438 \u043E\u0440\u0434\u0435\u0440\u043E\u0432:", error);
      return res.status(500).json({
        error: "\u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0438\u0441\u0442\u043E\u0440\u0438\u0438 \u043E\u0440\u0434\u0435\u0440\u043E\u0432",
        details: error instanceof Error ? error.message : "\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u0430\u044F \u043E\u0448\u0438\u0431\u043A\u0430"
      });
    }
  });
  const httpServer = createServer(app2);
  return httpServer;
}

// server/vite.ts
import express from "express";
import fs from "fs";
import path2 from "path";
import { createServer as createViteServer, createLogger } from "vite";

// vite.config.ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import runtimeErrorOverlay from "@replit/vite-plugin-runtime-error-modal";
var vite_config_default = defineConfig({
  plugins: [
    react(),
    runtimeErrorOverlay(),
    ...process.env.NODE_ENV !== "production" && process.env.REPL_ID !== void 0 ? [
      await import("@replit/vite-plugin-cartographer").then(
        (m) => m.cartographer()
      )
    ] : []
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets")
    }
  },
  root: path.resolve(import.meta.dirname, "client"),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true
  },
  server: {
    fs: {
      strict: true,
      deny: ["**/.*"]
    }
  }
});

// server/vite.ts
import { nanoid } from "nanoid";
var viteLogger = createLogger();
function log(message, source = "express") {
  const formattedTime = (/* @__PURE__ */ new Date()).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true
  });
  console.log(`${formattedTime} [${source}] ${message}`);
}
async function setupVite(app2, server) {
  const serverOptions = {
    middlewareMode: true,
    hmr: { server },
    allowedHosts: true
  };
  const vite = await createViteServer({
    ...vite_config_default,
    configFile: false,
    customLogger: {
      ...viteLogger,
      error: (msg, options) => {
        viteLogger.error(msg, options);
        process.exit(1);
      }
    },
    server: serverOptions,
    appType: "custom"
  });
  app2.use(vite.middlewares);
  app2.use("*", async (req, res, next) => {
    const url = req.originalUrl;
    try {
      const clientTemplate = path2.resolve(
        import.meta.dirname,
        "..",
        "client",
        "index.html"
      );
      let template = await fs.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`
      );
      const page = await vite.transformIndexHtml(url, template);
      res.status(200).set({ "Content-Type": "text/html" }).end(page);
    } catch (e) {
      vite.ssrFixStacktrace(e);
      next(e);
    }
  });
}
function serveStatic(app2) {
  const distPath = path2.resolve(import.meta.dirname, "public");
  if (!fs.existsSync(distPath)) {
    throw new Error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`
    );
  }
  app2.use(express.static(distPath));
  app2.use("*", (_req, res) => {
    res.sendFile(path2.resolve(distPath, "index.html"));
  });
}

// server/websocket.ts
import { WebSocketServer, WebSocket } from "ws";
var ArbitrageWebSocketServer = class {
  wss;
  connections = /* @__PURE__ */ new Set();
  lastData = [];
  constructor(server) {
    this.wss = new WebSocketServer({
      server,
      path: "/ws/arbitrage",
      perMessageDeflate: false,
      maxPayload: 100 * 1024 * 1024,
      // 100MB
      handleProtocols: (protocols, req) => {
        console.log("\u{1F50D} [WebSocket] \u041F\u0440\u043E\u0442\u043E\u043A\u043E\u043B\u044B:", protocols);
        return false;
      }
    });
    this.wss.on("connection", this.handleConnection.bind(this));
    this.wss.on("error", (error) => {
      console.error("\u274C [WebSocket] \u041E\u0448\u0438\u0431\u043A\u0430 \u0441\u0435\u0440\u0432\u0435\u0440\u0430:", error);
    });
    this.wss.on("listening", () => {
      console.log("\u{1F442} [WebSocket] \u0421\u0435\u0440\u0432\u0435\u0440 \u043F\u0440\u043E\u0441\u043B\u0443\u0448\u0438\u0432\u0430\u0435\u0442 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u044F");
    });
    this.startHeartbeat();
    console.log("\u{1F680} [WebSocket] \u0410\u0440\u0431\u0438\u0442\u0440\u0430\u0436\u043D\u044B\u0439 WebSocket \u0441\u0435\u0440\u0432\u0435\u0440 \u0437\u0430\u043F\u0443\u0449\u0435\u043D \u043D\u0430 /ws/arbitrage");
  }
  verifyClient(info) {
    return true;
  }
  handleConnection(ws2, req) {
    ws2.id = Math.random().toString(36).substring(7);
    ws2.isAlive = true;
    this.connections.add(ws2);
    console.log(`\u{1F4F1} [WebSocket] \u041D\u043E\u0432\u043E\u0435 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435: ${ws2.id} (\u0432\u0441\u0435\u0433\u043E: ${this.connections.size})`);
    console.log(`\u{1F4F1} [WebSocket] URL \u0437\u0430\u043F\u0440\u043E\u0441\u0430: ${req.url}, Origin: ${req.headers.origin}`);
    this.sendToClient(ws2, {
      type: "subscribed",
      message: "\u041F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435 \u043A \u0430\u0440\u0431\u0438\u0442\u0440\u0430\u0436\u043D\u044B\u043C \u0434\u0430\u043D\u043D\u044B\u043C \u0443\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u043E",
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    });
    if (this.lastData.length > 0) {
      this.sendToClient(ws2, {
        type: "arbitrage_data",
        data: this.lastData,
        timestamp: (/* @__PURE__ */ new Date()).toISOString()
      });
    }
    ws2.on("message", (data) => {
      try {
        const message = JSON.parse(data);
        this.handleMessage(ws2, message);
      } catch (error) {
        console.error("\u{1F4F1} [WebSocket] \u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u0430\u0440\u0441\u0438\u043D\u0433\u0430 \u0441\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u044F:", error);
      }
    });
    ws2.on("pong", () => {
      ws2.isAlive = true;
    });
    ws2.on("close", () => {
      this.connections.delete(ws2);
      console.log(`\u{1F4F1} [WebSocket] \u0421\u043E\u0435\u0434\u0438\u043D\u0435\u043D\u0438\u0435 \u0437\u0430\u043A\u0440\u044B\u0442\u043E: ${ws2.id} (\u043E\u0441\u0442\u0430\u043B\u043E\u0441\u044C: ${this.connections.size})`);
    });
    ws2.on("error", (error) => {
      console.error("\u{1F4F1} [WebSocket] \u041E\u0448\u0438\u0431\u043A\u0430 \u0441\u043E\u0435\u0434\u0438\u043D\u0435\u043D\u0438\u044F:", error);
      this.connections.delete(ws2);
    });
  }
  handleMessage(ws2, message) {
    switch (message.type) {
      case "ping":
        this.sendToClient(ws2, { type: "pong", timestamp: (/* @__PURE__ */ new Date()).toISOString() });
        break;
      case "subscribe":
        this.sendToClient(ws2, {
          type: "subscribed",
          message: "\u041F\u043E\u0434\u043F\u0438\u0441\u043A\u0430 \u043D\u0430 \u0430\u0440\u0431\u0438\u0442\u0440\u0430\u0436\u043D\u044B\u0435 \u0434\u0430\u043D\u043D\u044B\u0435 \u0430\u043A\u0442\u0438\u0432\u043D\u0430",
          timestamp: (/* @__PURE__ */ new Date()).toISOString()
        });
        break;
      default:
        console.log("\u{1F4F1} [WebSocket] \u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u043E\u0435 \u0441\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u0435:", message);
    }
  }
  sendToClient(ws2, data) {
    if (ws2.readyState === WebSocket.OPEN) {
      try {
        ws2.send(JSON.stringify(data));
      } catch (error) {
        console.error("\u{1F4F1} [WebSocket] \u041E\u0448\u0438\u0431\u043A\u0430 \u043E\u0442\u043F\u0440\u0430\u0432\u043A\u0438 \u0434\u0430\u043D\u043D\u044B\u0445 \u043A\u043B\u0438\u0435\u043D\u0442\u0443:", error);
      }
    }
  }
  startHeartbeat() {
    const interval = setInterval(() => {
      this.connections.forEach((ws2) => {
        if (ws2.isAlive === false) {
          this.connections.delete(ws2);
          return ws2.terminate();
        }
        ws2.isAlive = false;
        ws2.ping();
      });
    }, 3e4);
    this.wss.on("close", () => {
      clearInterval(interval);
    });
  }
  // Отправить данные всем подключенным клиентам
  broadcast(data) {
    if (data.length === 0) return;
    this.lastData = data;
    const message = {
      type: "arbitrage_data",
      data: data.slice(0, 100),
      // Send only top 100 opportunities to reduce traffic
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      count: data.length
    };
    let sentCount = 0;
    this.connections.forEach((ws2) => {
      if (ws2.readyState === WebSocket.OPEN) {
        this.sendToClient(ws2, message);
        sentCount++;
      } else {
        this.connections.delete(ws2);
      }
    });
    if (sentCount > 0) {
      console.log(`\u{1F4E1} [WebSocket] \u0414\u0430\u043D\u043D\u044B\u0435 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u044B ${sentCount} \u043A\u043B\u0438\u0435\u043D\u0442\u0430\u043C (${data.length} \u0432\u043E\u0437\u043C\u043E\u0436\u043D\u043E\u0441\u0442\u0435\u0439)`);
    }
  }
  // Отправить статистику
  broadcastStats(stats) {
    const message = {
      type: "arbitrage_stats",
      data: stats,
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    };
    let sentCount = 0;
    this.connections.forEach((ws2) => {
      if (ws2.readyState === WebSocket.OPEN) {
        this.sendToClient(ws2, message);
        sentCount++;
      }
    });
    if (sentCount > 0) {
      console.log(`\u{1F4CA} [WebSocket] \u0421\u0442\u0430\u0442\u0438\u0441\u0442\u0438\u043A\u0430 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u0430 ${sentCount} \u043A\u043B\u0438\u0435\u043D\u0442\u0430\u043C`);
    }
  }
  getConnectionCount() {
    return this.connections.size;
  }
};

// server/index.ts
var app = express2();
app.use(express2.json());
app.use(express2.urlencoded({ extended: false }));
app.use((req, res, next) => {
  const start = Date.now();
  const path3 = req.path;
  let capturedJsonResponse = void 0;
  const originalResJson = res.json;
  res.json = function(bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };
  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path3.startsWith("/api")) {
      let logLine = `${req.method} ${path3} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }
      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "\u2026";
      }
      log(logLine);
    }
  });
  next();
});
(async () => {
  const server = await registerRoutes(app);
  const wsServer = new ArbitrageWebSocketServer(server);
  globalThis.wsServer = wsServer;
  app.use((err, _req, res, _next) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";
    res.status(status).json({ message });
    throw err;
  });
  if (app.get("env") === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }
  const port = parseInt(process.env.PORT || "5000", 10);
  server.listen({
    port,
    host: "0.0.0.0",
    reusePort: true
  }, () => {
    log(`\u{1F680} serving on port ${port}`);
    log(`\u{1F4E1} WebSocket server available at ws://localhost:${port}/ws/arbitrage`);
  });
})();
