import axios from 'axios';

export interface GateFuturesData {
  contract: string;
  last: string;
  change_percentage: string;
  change_price: string; // ДОБАВЛЕНО: изменение цены за 24ч
  high_24h: string; // ДОБАВЛЕНО: максимальная цена за 24ч
  low_24h: string; // ДОБАВЛЕНО: минимальная цена за 24ч
  total_size: string;
  volume_24h: string;
  volume_24h_btc: string;
  volume_24h_usd: string;
  volume_24h_base: string;
  volume_24h_quote: string;
  volume_24h_settle: string;
  mark_price: string;
  funding_rate: string;
  funding_rate_indicative: string;
  index_price: string;
  quanto_base_rate: string;
  basis_rate: string;
  basis_value: string;
  lowest_ask: string;
  highest_bid: string;
  orderbook_id: number;
  trade_id: number;
  trade_size: number;
  position_size: number;
  config_change_time: number;
  in_delisting: boolean;
}

export class GateService {
  private readonly baseUrl = 'https://api.gateio.ws';
  private readonly apiKey: string;

  constructor() {
    this.apiKey = process.env.GATE_API_KEY || process.env.API_KEY || '';
  }

  async getFuturesTickers(): Promise<GateFuturesData[]> {
    try {
      console.log(`🔍 [Gate.io] Запрос к API: ${this.baseUrl}/api/v4/futures/usdt/tickers`);
      const response = await axios.get(`${this.baseUrl}/api/v4/futures/usdt/tickers`, {
        headers: this.apiKey ? { 'KEY': this.apiKey } : {},
        timeout: 10000,
      });

      console.log(`✅ [Gate.io] Статус ответа: ${response.status}`);
      console.log(`📊 [Gate.io] Структура ответа:`, {
        hasData: !!response.data,
        dataType: Array.isArray(response.data) ? 'array' : typeof response.data,
        dataLength: Array.isArray(response.data) ? response.data.length : 'not array'
      });

      if (response.data && Array.isArray(response.data)) {
        console.log(`🎯 [Gate.io] Найдено ${response.data.length} фьючерсных пар`);
        if (response.data.length > 0) {
          console.log(`🔍 [Gate.io] Пример данных:`, response.data[0]);
        }
        return response.data;
      }

      console.log(`⚠️ [Gate.io] Неожиданная структура ответа:`, response.data);
      return [];
    } catch (error) {
      console.error(`❌ [Gate.io] Ошибка API:`, {
        message: (error as any)?.message,
        status: (error as any)?.response?.status,
        statusText: (error as any)?.response?.statusText,
        data: (error as any)?.response?.data
      });
      return [];
    }
  }

  async getSpecificTicker(symbol: string): Promise<GateFuturesData | null> {
    try {
      const response = await axios.get(`${this.baseUrl}/api/v4/futures/usdt/tickers`, {
        params: { contract: symbol },
        headers: this.apiKey ? { 'KEY': this.apiKey } : {},
        timeout: 5000,
      });

      const tickers = response.data || [];
      return tickers.find((ticker: GateFuturesData) => ticker.contract === symbol) || null;
    } catch (error) {
      console.error(`Gate.io API Error for ${symbol}:`, error);
      return null;
    }
  }

  isHealthy(): boolean {
    // Для публичных данных API ключ не нужен
    return true;
  }

  getApiUrl(): string {
    return this.baseUrl;
  }
}
