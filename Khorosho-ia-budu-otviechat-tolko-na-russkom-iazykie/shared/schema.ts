import { sql } from "drizzle-orm";
import { pgTable, text, varchar, decimal, timestamp, integer, serial, numeric, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const arbitrageData = pgTable("arbitrage_data", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  symbol: text("symbol").notNull(),
  bingxPrice: decimal("bingx_price", { precision: 20, scale: 8 }).notNull(),
  gatePrice: decimal("gate_price", { precision: 20, scale: 8 }).notNull(),
  mexcPrice: decimal("mexc_price", { precision: 20, scale: 8 }),
  arbitragePercentage: decimal("arbitrage_percentage", { precision: 10, scale: 4 }).notNull(),
  bestExchange1: text("best_exchange1").default("bingx"),
  bestExchange2: text("best_exchange2").default("gate"),
  volume24h: decimal("volume_24h", { precision: 20, scale: 2 }).notNull(),
  lastUpdated: timestamp("last_updated").defaultNow(),
});

export const apiStatus = pgTable("api_status", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  exchange: text("exchange").notNull(),
  status: text("status").notNull(),
  lastPing: timestamp("last_ping").defaultNow(),
  requestsPerSecond: decimal("requests_per_second", { precision: 5, scale: 2 }),
});

export const apiKeys = pgTable("api_keys", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  exchange: text("exchange").notNull(),
  apiKey: text("api_key").notNull(),
  secretKey: text("secret_key").notNull(),
  isActive: text("is_active").notNull().default("true"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const balances = pgTable("balances", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  exchange: text("exchange").notNull(),
  symbol: text("symbol").notNull(),
  free: decimal("free", { precision: 20, scale: 8 }).notNull().default("0"),
  locked: decimal("locked", { precision: 20, scale: 8 }).notNull().default("0"),
  total: decimal("total", { precision: 20, scale: 8 }).notNull().default("0"),
  usdtValue: decimal("usdt_value", { precision: 20, scale: 2 }),
  lastUpdated: timestamp("last_updated").defaultNow(),
}, (table) => ({
  exchangeSymbolIdx: index("balances_exchange_symbol_idx").on(table.exchange, table.symbol),
}));

export const insertArbitrageDataSchema = createInsertSchema(arbitrageData).omit({
  id: true,
  lastUpdated: true,
});

export const insertApiStatusSchema = createInsertSchema(apiStatus).omit({
  id: true,
  lastPing: true,
});

export const insertApiKeysSchema = createInsertSchema(apiKeys).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertBalancesSchema = createInsertSchema(balances).omit({
  id: true,
  lastUpdated: true,
});

export type InsertArbitrageData = z.infer<typeof insertArbitrageDataSchema>;
export type ArbitrageData = typeof arbitrageData.$inferSelect;
export type InsertApiStatus = z.infer<typeof insertApiStatusSchema>;
export type InsertBalances = z.infer<typeof insertBalancesSchema>;
export type Balance = typeof balances.$inferSelect;
export type ApiStatus = typeof apiStatus.$inferSelect;
export type InsertApiKeys = z.infer<typeof insertApiKeysSchema>;
export type ApiKeys = typeof apiKeys.$inferSelect;

// Response types for API
export type ArbitrageOpportunity = {
  symbol: string;
  bingxPrice: number;
  gatePrice: number;
  mexcPrice?: number;
  arbitragePercentage: number;
  bestExchange1: string;
  bestExchange2: string;
  volume24h: number;
  lastUpdated: string;
  isProfit: boolean;
};

export type ArbitrageStats = {
  activeOpportunities: number;
  avgDifference: number;
  volume24h: string;
  apiRequestsPerSec: number;
  maxArbitrage: {
    symbol: string;
    percentage: number;
    bingxPrice: number;
    gatePrice: number;
  };
};

export type ConnectionStatus = {
  bingx: boolean;
  gate: boolean;
  lastUpdate: string;
};

// Historical price data for charting
export const priceHistory = pgTable('price_history', {
  id: serial('id').primaryKey(),
  symbol: varchar('symbol', { length: 20 }).notNull(),
  exchange: varchar('exchange', { length: 10 }).notNull(), // 'bingx', 'gate', или 'mexc'
  price: numeric('price', { precision: 20, scale: 8 }).notNull(),
  volume24h: numeric('volume24h', { precision: 20, scale: 2 }),
  timestamp: timestamp('timestamp').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // Index for fast queries
}, (table) => {
  return {
    symbolExchangeTimeIdx: index('price_history_symbol_exchange_time_idx').on(table.symbol, table.exchange, table.timestamp),
    timeIdx: index('price_history_time_idx').on(table.timestamp)
  };
});

// Arbitrage history for tracking profit opportunities over time
export const arbitrageHistory = pgTable('arbitrage_history', {
  id: serial('id').primaryKey(),
  symbol: varchar('symbol', { length: 20 }).notNull(),
  bingxPrice: numeric('bingx_price', { precision: 20, scale: 8 }).notNull(),
  gatePrice: numeric('gate_price', { precision: 20, scale: 8 }).notNull(),
  arbitragePercentage: numeric('arbitrage_percentage', { precision: 6, scale: 3 }).notNull(),
  volume24h: numeric('volume24h', { precision: 20, scale: 2 }),
  timestamp: timestamp('timestamp').default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => {
  return {
    symbolTimeIdx: index('arbitrage_history_symbol_time_idx').on(table.symbol, table.timestamp),
    timeIdx: index('arbitrage_history_time_idx').on(table.timestamp),
    percentageIdx: index('arbitrage_history_percentage_idx').on(table.arbitragePercentage)
  };
});

// Insert schemas for new tables
export const insertPriceHistorySchema = createInsertSchema(priceHistory).omit({
  id: true,
  timestamp: true,
});

export const insertArbitrageHistorySchema = createInsertSchema(arbitrageHistory).omit({
  id: true,
  timestamp: true,
});

// Types for new tables
export type InsertPriceHistory = z.infer<typeof insertPriceHistorySchema>;
export type PriceHistory = typeof priceHistory.$inferSelect;
export type InsertArbitrageHistory = z.infer<typeof insertArbitrageHistorySchema>;
export type ArbitrageHistoryData = typeof arbitrageHistory.$inferSelect;

// Chart data types
export type PriceChartData = {
  symbol: string;
  data: {
    timestamp: string;
    bingxPrice: number;
    gatePrice: number;
    arbitragePercentage: number;
    volume24h: number;
  }[];
};

export type HistoricalStats = {
  symbol: string;
  avgArbitragePercentage: number;
  maxArbitragePercentage: number;
  minArbitragePercentage: number;
  totalDataPoints: number;
  timeRange: string;
};
