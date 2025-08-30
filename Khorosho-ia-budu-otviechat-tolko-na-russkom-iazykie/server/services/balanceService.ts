import crypto from 'crypto';
import { storage } from '../storage';
import type { ApiKeys } from '@shared/schema';

interface ExchangeBalance {
  symbol: string;
  free: string;
  locked: string;
  total: string;
  usdtValue?: string;
}

interface BalanceApiResponse {
  exchange: string;
  balances: ExchangeBalance[];
  error?: string;
}

// BingX API для получения фьючерсных балансов (переписано по аналогии с Gate.io)
export async function getBingXBalances(apiKey: string, secretKey: string): Promise<BalanceApiResponse> {
  try {
    console.log(`🚀🚀🚀 [BingX] НАЧАЛО ПОЛУЧЕНИЯ БАЛАНСА! apiKey=${apiKey.substring(0, 10)}...`);
    console.log(`🔍 [BingX] Получение фьючерсного баланса аккаунта`);
    
    const baseUrl = 'https://open-api.bingx.com';
    const endpoint = '/openApi/swap/v2/user/balance';
    const timestamp = Date.now().toString();
    console.log(`📅 [BingX] Timestamp создан: ${timestamp}`);
    
    // Создаем параметры запроса
    const params = new URLSearchParams();
    params.append('timestamp', timestamp);
    const queryString = params.toString();
    
    // Создаем подпись HMAC SHA256
    const signature = crypto
      .createHmac('sha256', secretKey)
      .update(queryString)
      .digest('hex');
    
    const url = `${baseUrl}${endpoint}?${queryString}&signature=${signature}`;
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'X-BX-APIKEY': apiKey,
        'Content-Type': 'application/json'
      }
    });
    
    if (!response.ok) {
      console.error(`❌ [BingX] HTTP ошибка: ${response.status} ${response.statusText}`);
      return {
        exchange: 'bingx',
        balances: [],
        error: `HTTP ${response.status}: ${response.statusText}`
      };
    }
    
    const data = await response.json();
    console.log(`📊 [BingX] Структура ответа балансов:`, {
      hasData: !!data,
      dataType: typeof data,
      code: data?.code,
      hasDataField: !!data?.data,
      dataStructure: data?.data ? Object.keys(data.data) : []
    });
    
    if (data.code !== 0) {
      console.error(`❌ [BingX] API ошибка: ${data.msg} (код: ${data.code})`);
      return {
        exchange: 'bingx',
        balances: [],
        error: `${data.msg} (код: ${data.code})`
      };
    }
    
    // Парсим баланс BingX - ВСЕГДА показываем USDT баланс, даже если он 0
    const balances: ExchangeBalance[] = [];
    if (data.data && data.data.balance) {
      const balance = data.data.balance;
      // ВСЕГДА показываем фьючерсный баланс (включая 0, когда средства на споте)
      balances.push({
        symbol: balance.asset || 'USDT',
        free: balance.availableBalance || balance.available || '0',
        locked: (parseFloat(balance.balance || '0') - parseFloat(balance.availableBalance || balance.available || '0')).toString(),
        total: balance.balance || '0',
        usdtValue: balance.balance || '0'
      });
      
      console.log(`💰 [BingX] Фьючерсный баланс: ${balance.balance || '0'} USDT (включая нулевой баланс)`);
    } else {
      // Если API не вернул данные, показываем 0 баланс
      balances.push({
        symbol: 'USDT',
        free: '0',
        locked: '0',
        total: '0',
        usdtValue: '0'
      });
      console.log(`💰 [BingX] Нет данных от API - показываем нулевой баланс`);
    }
    
    console.log(`💰 [BingX] Найдено ${balances.length} активных балансов`);
    return { exchange: 'bingx', balances };
    
  } catch (error) {
    console.error(`❌ [BingX] Ошибка получения балансов:`, error);
    return {
      exchange: 'bingx',
      balances: [],
      error: `Ошибка подключения: ${error instanceof Error ? error.message : 'Неизвестная ошибка'}`
    };
  }
}

// Gate.io API для получения балансов
async function getGateBalances(apiKey: string, secretKey: string): Promise<BalanceApiResponse> {
  try {
    console.log(`🔍 [Gate.io] Получение балансов аккаунта`);
    
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const method = 'GET';
    const endpoint = '/api/v4/futures/usdt/accounts';
    const baseUrl = 'https://api.gateio.ws';
    
    // Создание подписи для Gate.io
    const payloadHash = crypto.createHash('sha512').update('').digest('hex');
    const signString = `${method}\n${endpoint}\n\n${payloadHash}\n${timestamp}`;
    const signature = crypto
      .createHmac('sha512', secretKey)
      .update(signString)
      .digest('hex');
    
    const url = `${baseUrl}${endpoint}`;
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'KEY': apiKey,
        'Timestamp': timestamp,
        'SIGN': signature,
        'Content-Type': 'application/json'
      }
    });
    
    if (!response.ok) {
      console.error(`❌ [Gate.io] HTTP ошибка: ${response.status} ${response.statusText}`);
      return {
        exchange: 'gate',
        balances: [],
        error: `HTTP ${response.status}: ${response.statusText}`
      };
    }
    
    const data = await response.json();
    console.log(`📊 [Gate.io] Структура ответа балансов:`, {
      hasData: !!data,
      dataType: typeof data,
      isArray: Array.isArray(data),
      length: Array.isArray(data) ? data.length : 'not array'
    });
    
    // Парсим балансы Gate.io
    const balances: ExchangeBalance[] = [];
    if (data && data.total) {
      // Gate.io возвращает общий баланс аккаунта
      if (parseFloat(data.total) > 0) {
        balances.push({
          symbol: 'USDT',
          free: data.available || '0',
          locked: (parseFloat(data.total) - parseFloat(data.available || '0')).toString(),
          total: data.total,
          usdtValue: data.total
        });
      }
    }
    
    console.log(`💰 [Gate.io] Найдено ${balances.length} активных балансов`);
    return { exchange: 'gate', balances };
    
  } catch (error) {
    console.error(`❌ [Gate.io] Ошибка получения балансов:`, error);
    return {
      exchange: 'gate',
      balances: [],
      error: `Ошибка подключения: ${error instanceof Error ? error.message : 'Неизвестная ошибка'}`
    };
  }
}

// Основная функция для получения всех балансов
export async function fetchAllBalances(): Promise<BalanceApiResponse[]> {
  console.log("🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟");
  console.log("🚀🚀🚀 [BalanceService] НАЧАЛО ПОЛУЧЕНИЯ БАЛАНСОВ - fetchAllBalances вызвана!");
  console.log("🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟");
  console.log("📋 [BalanceService] Инициализация results массива...");
  const results: BalanceApiResponse[] = [];
  
  try {
    // Получаем активные API ключи
    console.log("📋 [BalanceService] Получаем API ключи из storage...");
    const apiKeys = await storage.getApiKeys();
    console.log("📋 [BalanceService] Всего API ключей из storage:", apiKeys.length);
    const activeKeys = apiKeys.filter(key => key.isActive === "true");
    console.log("📋 [BalanceService] Активных ключей после фильтрации:", activeKeys.length);
    
    console.log(`🔑 [BalanceService] Найдено ${activeKeys.length} активных API ключей`);
    
    // Выводим информацию о каждом ключе
    activeKeys.forEach((key, index) => {
      console.log(`🔑 [BalanceService] Ключ ${index + 1}: ${key.exchange} (активен: ${key.isActive})`);
      console.log(`🔑 [BalanceService] Детали ключа ${index + 1}: API=${key.apiKey.substring(0, 15)}... Secret=${key.secretKey.substring(0, 15)}... isActive="${key.isActive}"`);
    });
    
    if (activeKeys.length === 0) {
      console.log(`⚠️ [BalanceService] Нет активных API ключей для получения балансов`);
      return results;
    }
    
    // Получаем балансы с каждой биржи параллельно
    const balancePromises = activeKeys.map(async (key: ApiKeys) => {
      console.log(`🚀 [BalanceService] Начинаем получение балансов для ${key.exchange}`);
      console.log(`🚀 [BalanceService] Тип exchange: "${typeof key.exchange}", значение: "${key.exchange}"`);
      
      if (key.exchange === 'bingx') {
        console.log(`📞 [BalanceService] Вызываем getBingXBalances для ключа ${key.apiKey.substring(0, 15)}...`);
        return getBingXBalances(key.apiKey, key.secretKey);
      } else if (key.exchange === 'gate') {
        console.log(`📞 [BalanceService] Вызываем getGateBalances для ключа ${key.apiKey.substring(0, 15)}...`);
        return getGateBalances(key.apiKey, key.secretKey);
      } else {
        console.warn(`⚠️ [BalanceService] Неподдерживаемая биржа: ${key.exchange}`);
        return {
          exchange: key.exchange,
          balances: [],
          error: 'Неподдерживаемая биржа'
        };
      }
    });
    
    const balanceResults = await Promise.allSettled(balancePromises);
    
    balanceResults.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        results.push(result.value);
      } else {
        console.error(`❌ [BalanceService] Ошибка получения балансов для ключа ${index}:`, result.reason);
        results.push({
          exchange: activeKeys[index].exchange,
          balances: [],
          error: `Ошибка: ${result.reason instanceof Error ? result.reason.message : 'Неизвестная ошибка'}`
        });
      }
    });
    
    // Подсчитываем общую статистику
    const totalBalances = results.reduce((sum, result) => sum + result.balances.length, 0);
    const totalErrors = results.filter(result => result.error).length;
    
    console.log(`📊 [BalanceService] Результат: ${totalBalances} балансов получено, ${totalErrors} ошибок`);
    
    return results;
    
  } catch (error) {
    console.error(`❌ [BalanceService] Критическая ошибка получения балансов:`, error);
    return results;
  }
}

// Функция для конвертации в USDT (упрощённая версия)
export function calculateUSDTValue(symbol: string, amount: string, currentPrices: any): string {
  if (symbol === 'USDT') return amount;
  
  // Здесь можно добавить логику конвертации других токенов в USDT
  // Пока возвращаем 0 для не-USDT токенов
  return '0';
}