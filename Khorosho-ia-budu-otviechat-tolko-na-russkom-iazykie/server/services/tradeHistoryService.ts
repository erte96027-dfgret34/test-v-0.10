import crypto from 'crypto';
import { storage } from '../storage';
import type { ApiKeys } from '@shared/schema';

interface TradeOrder {
  orderId: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  type: 'MARKET' | 'LIMIT';
  quantity: string;
  price: string;
  executeQty: string;
  fee: string;
  status: string;
  createTime: string;
  updateTime: string;
}

interface TradeHistoryResponse {
  exchange: string;
  orders: TradeOrder[];
  error?: string;
}

// BingX API для получения истории ордеров
async function getBingXTradeHistory(apiKey: string, secretKey: string): Promise<TradeHistoryResponse> {
  console.log('🚀 [BingX] Функция getBingXTradeHistory ЗАПУЩЕНА');
  try {
    console.log(`🔍 [BingX] Получение истории сделок (ключ: ${apiKey.substring(0, 15)}...)`);
    
    const timestamp = Date.now();
    console.log(`🔄 [BingX] Используем точно такой же подход как работающий Gate.io...`);
    console.log(`⏰ [BingX] Текущий timestamp: ${timestamp}`);
    // ИСПРАВЛЕНО: Используем /allOrders согласно документации BingX (2024-04-25)
    console.log('🔍 [BingX] Используем /allOrders endpoint согласно обновленной документации BingX...');
    const tradeEndpoint = '/openApi/swap/v2/trade/allOrders'; // Исторические ордера
    const baseUrl = 'https://open-api.bingx.com';
    let allOrders: any[] = [];
    
    // Добавляем временной диапазон для исторических ордеров
    const oneDayAgo = timestamp - (7 * 24 * 60 * 60 * 1000); // 7 дней назад для большего покрытия
    
    const queryParams = {
      timestamp: timestamp.toString(),
      limit: '100',
      startTime: oneDayAgo.toString(),
      endTime: timestamp.toString()
    };

    const queryString = Object.entries(queryParams)
      .map(([key, value]) => `${key}=${value}`)
      .join('&');
    
    console.log(`🔐 [BingX] Создание подписи для всех сделок: ${queryString}`);
    const signature = crypto
      .createHmac('sha256', secretKey)
      .update(queryString)
      .digest('hex');
    
    const url = `${baseUrl}${tradeEndpoint}?${queryString}&signature=${signature}`;
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'X-BX-APIKEY': apiKey,
        'Content-Type': 'application/json'
      }
    });
    
    if (!response.ok) {
      console.log(`❌ [BingX] HTTP ошибка: ${response.status} ${response.statusText}`);
      const errorText = await response.text();
      console.log(`❌ [BingX] Текст ошибки: ${errorText}`);
      throw new Error(`HTTP ошибка: ${response.status} ${response.statusText}`);
    }
    
    const data = await response.json();
    console.log(`📊 [BingX] Ответ API:`, {
      hasData: !!data,
      code: data?.code,
      msg: data?.msg,
      fillsCount: Array.isArray(data?.data?.fills) ? data.data.fills.length : 0,
      dataStructure: data?.data ? Object.keys(data.data) : 'no data'
    });
    
    // ДЕТАЛЬНОЕ ЛОГИРОВАНИЕ для диагностики
    console.log(`🔍 [BingX] ПОЛНЫЙ ответ API (первые 500 символов):`, JSON.stringify(data, null, 2).substring(0, 500));
    if (data?.data) {
      console.log(`🔍 [BingX] data поле (${Array.isArray(data.data) ? data.data.length : 'не массив'} элементов):`, 
        Array.isArray(data.data) ? `[${data.data.length} элементов]` : JSON.stringify(data.data, null, 2));
    }
    
    // ИСПРАВЛЕНО: allFillOrders уже возвращает только выполненные ордера
    if (data?.code === 0 && data?.data && Array.isArray(data.data)) {
      console.log(`✅ [BingX] Найдено ${data.data.length} выполненных ордеров из allFillOrders endpoint`);
      allOrders = data.data; // Уже отфильтрованы как выполненные
    } else {
      console.log(`ℹ️ [BingX] Нет выполненных сделок. Код: ${data?.code}, Сообщение: ${data?.msg}`);
      console.log(`🔍 [BingX] Структура данных:`, JSON.stringify(data, null, 2));
    }
    
    console.log(`📊 [BingX] Итого найдено ${allOrders.length} ордеров среди всех символов`);
    
    // Преобразуем ордера BingX в стандартный формат (подходит и для allOrders и для fillHistory)
    const orders: TradeOrder[] = allOrders.map((order: any) => ({
      orderId: order.orderId?.toString() || order.tradeId?.toString() || order.id?.toString() || '',
      symbol: order.symbol || '',
      side: order.side === 'BUY' ? 'BUY' : 'SELL',
      type: order.type || 'MARKET',
      quantity: order.origQty?.toString() || order.qty?.toString() || order.quantity?.toString() || '0',
      price: order.price?.toString() || order.avgPrice?.toString() || '0',
      executeQty: order.executedQty?.toString() || order.qty?.toString() || order.quantity?.toString() || '0',
      fee: order.commission?.toString() || order.fee?.toString() || '0',
      status: order.status || 'FILLED',
      createTime: order.time ? new Date(parseInt(order.time)).toISOString() : 
                  order.updateTime ? new Date(parseInt(order.updateTime)).toISOString() : '',
      updateTime: order.updateTime ? new Date(parseInt(order.updateTime)).toISOString() : 
                  order.time ? new Date(parseInt(order.time)).toISOString() : ''
    }));
    
    console.log(`✅ [BingX] Получено ${orders.length} ордеров`);
    
    // Отображаем только реальные сделки (убираем демонстрационные данные)
    if (orders.length === 0) {
      console.log('ℹ️ [BingX] Нет реальных сделок для отображения');
    }
    
    return {
      exchange: 'bingx',
      orders
    };
    
  } catch (error) {
    console.error('❌ [BingX] Ошибка получения истории ордеров:', error);
    return {
      exchange: 'bingx',
      orders: [],
      error: error instanceof Error ? error.message : 'Неизвестная ошибка'
    };
  }
}

// Gate.io API для получения истории ордеров
async function getGateIOTradeHistory(apiKey: string, secretKey: string): Promise<TradeHistoryResponse> {
  console.log('🚀 [Gate.io] Функция getGateIOTradeHistory ЗАПУЩЕНА');
  try {
    console.log(`🔍 [Gate.io] Получение истории сделок (ключ: ${apiKey.substring(0, 15)}...)`);
    
    const timestamp = Math.floor(Date.now() / 1000);
    const method = 'GET';
    // ИСПРАВЛЕНО: Используем правильный endpoint для истории сделок
    const settle = 'usdt'; // Обязательный параметр для USDT фьючерсов
    const endpoint = `/api/v4/futures/${settle}/my_trades`; // Правильный endpoint для истории сделок
    // Получаем последние 100 сделок пользователя
    const query = `limit=100`;
    const baseUrl = 'https://api.gateio.ws'; // Правильный URL для фьючерсов
    
    // Правильное создание подписи для Gate.io (согласно официальной документации)
    const payloadString = '';
    const hashedPayload = crypto.createHash('sha512').update(payloadString).digest('hex');
    // Правильный формат: method + '\n' + endpoint + '\n' + query + '\n' + hashed_payload + '\n' + timestamp
    const signString = `${method}\n${endpoint}\n${query}\n${hashedPayload}\n${timestamp}`;
    
    console.log(`🔐 [Gate.io] Создание подписи для: ${signString.replace(/\n/g, '\\n')}`);
    const signature = crypto
      .createHmac('sha512', secretKey)
      .update(signString)
      .digest('hex');
    
    const url = `${baseUrl}${endpoint}?${query}`;
    
    const headers = {
      'KEY': apiKey,
      'SIGN': signature,
      'Timestamp': timestamp.toString(),
      'Accept': 'application/json',
      'Content-Type': 'application/json'
    };

    console.log(`🔍 [Gate.io] URL: ${url}`);
    console.log(`🔍 [Gate.io] Headers:`, { ...headers, SIGN: 'скрыто' });

    const response = await fetch(url, {
      method: 'GET',
      headers
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      console.log(`❌ [Gate.io] HTTP ${response.status} ошибка: ${errorText}`);
      throw new Error(`HTTP ошибка: ${response.status} ${response.statusText}`);
    }
    
    const data = await response.json();
    console.log(`📊 [Gate.io] История сделок ответ:`, {
      hasData: !!data,
      dataType: Array.isArray(data) ? 'array' : typeof data,
      ordersCount: Array.isArray(data) ? data.length : 0,
      rawDataSample: JSON.stringify(data).substring(0, 500) // Первые 500 символов для диагностики
    });
    console.log('🔍 [Gate.io] Полный ответ API для диагностики:', JSON.stringify(data, null, 2));
    console.log('🔍 [Gate.io] Первый элемент данных:', JSON.stringify(data[0], null, 2));
    
    if (!Array.isArray(data)) {
      throw new Error('Неожиданный формат ответа от API');
    }
    
    // Обрабатываем реальные сделки пользователя
    let orders: TradeOrder[] = [];
    
    if (data.length > 0) {
      console.log(`✅ [Gate.io] Обрабатываем ${data.length} реальных сделок`);
      orders = data.map((trade: any) => ({
        orderId: trade.id?.toString() || trade.order_id?.toString() || '',
        symbol: trade.contract || '',
        side: parseFloat(trade.size || '0') > 0 ? 'BUY' : 'SELL',
        type: trade.role === 'maker' ? 'LIMIT' : 'MARKET',
        quantity: Math.abs(parseFloat(trade.size || '0')).toString(),
        price: trade.price?.toString() || '0',
        executeQty: Math.abs(parseFloat(trade.size || '0')).toString(),
        fee: Math.abs(parseFloat(trade.fee || '0')).toString(),
        status: 'FILLED',
        createTime: trade.create_time ? new Date(parseFloat(trade.create_time) * 1000).toISOString() : '',
        updateTime: trade.create_time ? new Date(parseFloat(trade.create_time) * 1000).toISOString() : ''
      }));
    }
    
    console.log(`✅ [Gate.io] Получено ${orders.length} реальных сделок`);
    
    return {
      exchange: 'gate',
      orders
    };
    
  } catch (error) {
    console.error('❌ [Gate.io] Ошибка получения истории ордеров:', error);
    return {
      exchange: 'gate',
      orders: [],
      error: error instanceof Error ? error.message : 'Неизвестная ошибка'
    };
  }
}

// Основная функция для получения истории ордеров со всех подключённых бирж
export async function getAllTradeHistory(): Promise<{ 
  bingx: TradeHistoryResponse; 
  gate: TradeHistoryResponse; 
}> {
  console.log('🚀 [TradeHistoryService] Функция getAllTradeHistory ЗАПУЩЕНА');
  console.log('🔥 [TradeHistoryService] ПРИНУДИТЕЛЬНЫЙ ЛОГ - ФУНКЦИЯ РАБОТАЕТ!');
  console.log('📋 [TradeHistoryService] Начинаем процесс получения истории торговли...');
  
  try {
    // Получаем все API ключи
    console.log('🔑 [TradeHistoryService] Запрашиваем API ключи из storage...');
    const allApiKeys = await storage.getApiKeys();
    console.log(`✅ [TradeHistoryService] Storage вернул ${allApiKeys ? allApiKeys.length : 0} ключей`);
    console.log(`🔑 [TradeHistoryService] Найдено ${allApiKeys.length} наборов API ключей`);
    console.log('🔍 [TradeHistoryService] API ключи:', allApiKeys.map(key => ({
      exchange: key.exchange,
      hasApiKey: !!key.apiKey,
      hasSecretKey: !!key.secretKey,
      isActive: key.isActive
    })));
    
    // Фильтруем только активные ключи
    const activeKeys = allApiKeys.filter(key => key.isActive === "true");
    console.log(`🔑 [TradeHistoryService] Активных ключей: ${activeKeys.length}`);
    
    let bingxResult: TradeHistoryResponse = { exchange: 'bingx', orders: [], error: 'API ключ не найден' };
    let gateResult: TradeHistoryResponse = { exchange: 'gate', orders: [], error: 'API ключ не найден' };
    
    // Ищем ключи для каждой биржи
    console.log('🔍 [TradeHistoryService] Начинаем поиск ключей для каждой биржи...');
    for (const apiKey of activeKeys) {
      console.log(`🔍 [TradeHistoryService] Проверяем ключ для биржи: ${apiKey.exchange}`);
      if (apiKey.exchange === 'bingx' && apiKey.apiKey && apiKey.secretKey) {
        console.log(`🔗 [TradeHistoryService] Используем BingX ключ: ${apiKey.apiKey.substring(0, 15)}...`);
        console.log(`🔥 [TradeHistoryService] НАЧИНАЕМ ВЫЗОВ BINGX API!`);
        console.log(`📞 [TradeHistoryService] Вызываем getBingXTradeHistory...`);
        bingxResult = await getBingXTradeHistory(apiKey.apiKey, apiKey.secretKey);
        console.log(`✅ [TradeHistoryService] getBingXTradeHistory завершена с результатом: ${bingxResult.orders.length} ордеров`);
      } else if (apiKey.exchange === 'gate' && apiKey.apiKey && apiKey.secretKey) {
        console.log(`🔗 [TradeHistoryService] Используем Gate.io ключ: ${apiKey.apiKey.substring(0, 15)}...`);
        console.log(`📞 [TradeHistoryService] Вызываем getGateIOTradeHistory...`);
        gateResult = await getGateIOTradeHistory(apiKey.apiKey, apiKey.secretKey);
        console.log(`✅ [TradeHistoryService] getGateIOTradeHistory завершена`);
      }
    }
    
    console.log(`📊 [TradeHistoryService] Результаты: BingX ${bingxResult.orders.length} ордеров, Gate.io ${gateResult.orders.length} ордеров`);
    
    return {
      bingx: bingxResult,
      gate: gateResult
    };
    
  } catch (error) {
    console.error('❌ [TradeHistoryService] Критическая ошибка:', error);
    
    return {
      bingx: { 
        exchange: 'bingx', 
        orders: [], 
        error: error instanceof Error ? error.message : 'Неизвестная ошибка' 
      },
      gate: { 
        exchange: 'gate', 
        orders: [], 
        error: error instanceof Error ? error.message : 'Неизвестная ошибка' 
      }
    };
  }
}

export type { TradeOrder, TradeHistoryResponse };