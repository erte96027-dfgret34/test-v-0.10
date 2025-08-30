import axios from 'axios';

export interface BingXFuturesData {
  symbol: string;
  priceChange: string;
  priceChangePercent: string;
  lastPrice: string;
  lastQty: string;
  highPrice: string;
  lowPrice: string;
  volume: string;
  quoteVolume: string;
  openPrice: string;
  closeTime: number;
  firstId: number;
  lastId: number;
  count: number;
}

export class BingXService {
  private readonly baseUrl = 'https://open-api.bingx.com';
  private readonly apiKey: string;

  constructor() {
    this.apiKey = process.env.BINGX_API_KEY || process.env.API_KEY || '';
  }

  async getFuturesTickers(): Promise<BingXFuturesData[]> {
    try {
      console.log(`🔍 [BingX] Запрос к API: ${this.baseUrl}/openApi/swap/v2/quote/ticker`);
      const response = await axios.get(`${this.baseUrl}/openApi/swap/v2/quote/ticker`, {
        headers: this.apiKey ? { 'X-BX-APIKEY': this.apiKey } : {},
        timeout: 10000,
      });

      console.log(`✅ [BingX] Статус ответа: ${response.status}`);
      console.log(`📊 [BingX] Структура ответа:`, {
        hasData: !!response.data,
        dataType: Array.isArray(response.data) ? 'array' : typeof response.data,
        dataKeys: response.data ? Object.keys(response.data) : [],
        dataLength: Array.isArray(response.data) ? response.data.length : 'not array',
        hasDataField: response.data && response.data.data ? true : false,
        dataFieldType: response.data && response.data.data ? (Array.isArray(response.data.data) ? 'array' : typeof response.data.data) : 'none',
        dataFieldLength: response.data && Array.isArray(response.data.data) ? response.data.data.length : 'not array'
      });

      if (response.data && response.data.data && Array.isArray(response.data.data)) {
        console.log(`🎯 [BingX] Найдено ${response.data.data.length} фьючерсных пар`);
        if (response.data.data.length > 0) {
          console.log(`🔍 [BingX] Пример данных:`, response.data.data[0]);
        }
        return response.data.data;
      }
      
      if (response.data && Array.isArray(response.data)) {
        console.log(`🎯 [BingX] Данные в корневом массиве: ${response.data.length} элементов`);
        return response.data;
      }
      
      console.log(`⚠️ [BingX] Неожиданная структура ответа:`, response.data);
      return [];
    } catch (error) {
      console.error(`❌ [BingX] Ошибка API:`, {
        message: (error as any)?.message,
        status: (error as any)?.response?.status,
        statusText: (error as any)?.response?.statusText,
        data: (error as any)?.response?.data
      });
      return [];
    }
  }

  async getSpecificTicker(symbol: string): Promise<BingXFuturesData | null> {
    try {
      const response = await axios.get(`${this.baseUrl}/openApi/swap/v2/quote/ticker`, {
        params: { symbol },
        headers: this.apiKey ? { 'X-BX-APIKEY': this.apiKey } : {},
        timeout: 5000,
      });

      return response.data?.data || null;
    } catch (error) {
      console.error(`BingX API Error for ${symbol}:`, error);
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
