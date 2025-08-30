export interface ArbitrageOpportunity {
  symbol: string;
  bingxPrice: number;
  gatePrice: number;
  mexcPrice?: number;
  arbitragePercentage: number;
  volume24h: number;
  lastUpdated: string;
  isProfit: boolean;
  bestExchange1?: string;
  bestExchange2?: string;
}

export interface ArbitrageStats {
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
}

export interface ConnectionStatus {
  bingx: boolean;
  gate: boolean;
  lastUpdate: string;
}

export interface SystemHealth {
  bingx: boolean;
  gate: boolean;
  monitoring: boolean;
  bingxCoins?: number;
  gateCoins?: number;
  bingxPing?: number;
  gatePing?: number;
}

export type SortOption = 'arbitrage_desc' | 'arbitrage_asc' | 'volume_desc' | 'symbol_asc';

export interface FilterOptions {
  minArbitrage?: number;
  minVolume?: number;
  searchSymbol?: string;
  onlyProfit?: boolean;
  btcPairs?: boolean;
}
