import axios, { type AxiosResponse } from 'axios';

export interface MexcFuturesData {
  symbol: string;
  lastPrice: string;
  bidPrice?: string;
  askPrice?: string;
  volume24h?: string;
  priceChange?: string;
  priceChangePercent?: string;
  prevClosePrice?: string;
  bidQty?: string;
  askQty?: string;
}

export interface MexcContractDetail {
  symbol: string;
  displayName: string;
  displayNameEn: string;
  positionOpenType: number;
  baseCoin: string;
  quoteCoin: string;
  settleCoin: string;
  contractSize: number;
  minLeverage: number;
  maxLeverage: number;
  priceScale: number;
  volScale: number;
  amountScale: number;
  priceUnit: number;
  volUnit: number;
  minVol: number;
  maxVol: number;
  bidLimitPriceRate: number;
  askLimitPriceRate: number;
  takerFeeRate: number;
  makerFeeRate: number;
  maintenanceMarginRate: number;
  initialMarginRate: number;
  riskBaseVol: number;
  riskIncrVol: number;
  riskIncrMmr: number;
  riskIncrImr: number;
  riskLevelLimit: number;
  priceCoefficientVariation: number;
  indexOrigin: string[];
  state: number;
  isNew: boolean;
  isHot: boolean;
  isHidden: boolean;
}

export interface MexcApiResponse {
  success?: boolean;
  code?: number;
  data?: any;
}

export class MexcService {
  private readonly baseUrl = 'https://contract.mexc.com';
  private readonly endpoint = '/api/v1/contract/ticker';

  constructor() {}

  async getFuturesData(): Promise<MexcFuturesData[]> {
    console.log(`🔍 [MEXC] Запрос к API: ${this.baseUrl}${this.endpoint}`);
    
    try {
      const response: AxiosResponse<MexcFuturesData[]> = await axios.get(
        `${this.baseUrl}${this.endpoint}`,
        {
          timeout: 15000,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Accept': 'application/json'
          }
        }
      );

      console.log(`✅ [MEXC] Статус ответа: ${response.status}`);
      
      if (!response.data) {
        throw new Error('MEXC API не вернул данные');
      }

      const data = response.data;
      
      console.log(`📊 [MEXC] Структура ответа: {`, 
        `hasData: ${!!data},`, 
        `dataType: '${typeof data}',`, 
        `dataLength: ${Array.isArray(data) ? data.length : 'not array'},`,
        `keys: ${data ? Object.keys(data).slice(0, 10) : 'none'} }`
      );

      // Новый MEXC фьючерсный API возвращает объект с данными внутри
      let tickerData;
      if (data && data.success === true && Array.isArray(data.data)) {
        tickerData = data.data;
        console.log(`🎯 [MEXC] API успешно ответил, найдено ${tickerData.length} контрактов`);
      } else if (Array.isArray(data)) {
        tickerData = data;
        console.log(`🎯 [MEXC] Данные в корневом массиве: ${tickerData.length} элементов`);
      } else {
        console.log(`📊 [MEXC] Детальная структура ответа:`, {
          success: data?.success,
          code: data?.code,
          hasData: !!data?.data,
          dataType: data?.data ? (Array.isArray(data.data) ? 'array' : typeof data.data) : 'none',
          dataLength: Array.isArray(data?.data) ? data.data.length : 'not array',
          keys: data ? Object.keys(data) : 'none'
        });
        throw new Error('MEXC API вернул неожиданную структуру данных');
      }

      console.log(`🎯 [MEXC] Найдено ${tickerData.length} фьючерсных контрактов`);
      
      if (tickerData.length > 0) {
        const example = tickerData[0];
        console.log(`🔍 [MEXC] Пример данных:`, JSON.stringify(example, null, 2));
        
        // Анализируем время обновления данных
        if (example.closeTime) {
          const closeTime = new Date(example.closeTime);
          const now = new Date();
          const ageMs = now.getTime() - closeTime.getTime();
          console.log(`⏰ [MEXC] Возраст данных: ${ageMs}ms (${Math.round(ageMs/1000)}s)`);
          console.log(`🕐 [MEXC] Последнее обновление: ${closeTime.toISOString()}`);
          console.log(`🕐 [MEXC] Текущее время: ${now.toISOString()}`);
        }
      }

      // Преобразуем фьючерсные данные в нужный формат и фильтруем только USDT пары
      const futuresData: MexcFuturesData[] = tickerData
        .filter((ticker: any) => ticker.symbol && ticker.symbol.includes('_USDT'))
        .map((ticker: any) => ({
          symbol: ticker.symbol, // Уже в формате BTC_USDT
          lastPrice: ticker.lastPrice ? ticker.lastPrice.toString() : '0',
          bidPrice: ticker.bid1 ? ticker.bid1.toString() : '0',
          askPrice: ticker.ask1 ? ticker.ask1.toString() : '0',
          volume24h: ticker.volume24 ? ticker.volume24.toString() : '0',
          priceChange: ticker.riseFallValue ? ticker.riseFallValue.toString() : '0',
          priceChangePercent: ticker.riseFallRate ? (ticker.riseFallRate * 100).toString() : '0'
        }));

      console.log(`🎯 [MEXC] Отфильтровано ${futuresData.length} USDT пар из ${data.length} общих`);

      return futuresData;

    } catch (error: any) {
      console.error(`❌ [MEXC] Ошибка запроса:`, error.message);
      if (error.code === 'ECONNABORTED') {
        throw new Error('MEXC API timeout - превышено время ожидания');
      } else if (error.response) {
        throw new Error(`MEXC API error ${error.response.status}: ${error.response.statusText}`);
      } else if (error.request) {
        throw new Error('MEXC API недоступен - нет ответа от сервера');
      } else {
        throw new Error(`MEXC API ошибка: ${error.message}`);
      }
    }
  }
}