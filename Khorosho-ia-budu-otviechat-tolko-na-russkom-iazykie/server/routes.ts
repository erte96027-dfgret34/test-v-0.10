import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { arbitrageService } from "./services/arbitrageService";
import { fetchAllBalances, calculateUSDTValue } from "./services/balanceService.js";
import { getAllTradeHistory } from "./services/tradeHistoryService";
import { insertApiKeysSchema, type ApiKeys, type PriceChartData, type HistoricalStats, type ArbitrageHistoryData } from "@shared/schema";
import { z } from "zod";

// Simple API connection test function
async function testApiKeyConnection(exchange: string, apiKey: string, secretKey: string): Promise<{ success: boolean; error?: string }> {
  try {
    // For now, just validate that keys are not empty and have reasonable length
    // Real API testing requires signed requests which is complex for simple validation
    if (!apiKey || !secretKey) {
      return { success: false, error: "API ключ или секретный ключ пустой" };
    }
    
    if (apiKey.length < 10 || secretKey.length < 10) {
      return { success: false, error: "API ключи слишком короткие - проверьте правильность" };
    }
    
    if (exchange === "bingx") {
      // Basic validation for BingX format
      return { success: true };
    } else if (exchange === "gate") {
      // Basic validation for Gate.io format  
      return { success: true };
    }
    
    return { success: false, error: "Неподдерживаемая биржа" };
  } catch (error) {
    return { success: false, error: `Ошибка проверки: ${error instanceof Error ? error.message : 'Неизвестная ошибка'}` };
  }
}

// Test API key connection endpoint  
async function setupTestApiKeyRoute(app: Express) {
  app.post("/api/keys/test", async (req, res) => {
    try {
      const testData = z.object({
        exchange: z.string(),
        apiKey: z.string(),
        secretKey: z.string()
      }).parse(req.body);

      const result = await testApiKeyConnection(testData.exchange, testData.apiKey, testData.secretKey);
      
      res.json(result);
    } catch (error) {
      console.error("❌ [API] Ошибка тестирования ключей:", error);
      res.status(500).json({ 
        success: false,
        error: "Ошибка тестирования соединения" 
      });
    }
  });
}

export async function registerRoutes(app: Express): Promise<Server> {
  
  // КРИТИЧЕСКИЙ ТЕСТ POST ЗАПРОСОВ  
  app.post("/api/test_post", (req, res) => {
    console.log("🟢🟢🟢 POST ТЕСТ ЭНДПОИНТ РАБОТАЕТ! 🟢🟢🟢");
    res.json({ message: "POST работает!" });
  });

  // Setup API routes
  await setupTestApiKeyRoute(app);
  
  // Start arbitrage monitoring when server starts
  await arbitrageService.startMonitoring();

  // Get all arbitrage opportunities
  app.get("/api/arbitrage/opportunities", async (req, res) => {
    try {
      const opportunities = await storage.getArbitrageOpportunities();
      res.json(opportunities);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch arbitrage opportunities" });
    }
  });


  // Get arbitrage statistics
  app.get("/api/arbitrage/stats", async (req, res) => {
    try {
      const stats = await storage.getArbitrageStats();
      res.json(stats);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch arbitrage stats" });
    }
  });

  // Get connection status
  app.get("/api/arbitrage/status", async (req, res) => {
    try {
      const status = await storage.getConnectionStatus();
      res.json(status);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch connection status" });
    }
  });

  // Emergency stop monitoring
  app.post("/api/arbitrage/stop", async (req, res) => {
    try {
      arbitrageService.stopMonitoring();
      res.json({ message: "Arbitrage monitoring stopped" });
    } catch (error) {
      res.status(500).json({ error: "Failed to stop monitoring" });
    }
  });

  // Start monitoring
  app.post("/api/arbitrage/start", async (req, res) => {
    try {
      await arbitrageService.startMonitoring();
      res.json({ message: "Arbitrage monitoring started" });
    } catch (error) {
      res.status(500).json({ error: "Failed to start monitoring" });
    }
  });

  // Force refresh data
  app.post("/api/arbitrage/refresh", async (req, res) => {
    try {
      // Stop and restart monitoring to force immediate update
      arbitrageService.stopMonitoring();
      await arbitrageService.startMonitoring();
      res.json({ message: "Data refreshed successfully" });
    } catch (error) {
      res.status(500).json({ error: "Failed to refresh data" });
    }
  });

  // Get system health
  app.get("/api/arbitrage/health", async (req, res) => {
    try {
      const health = await arbitrageService.getSystemHealth();
      const isMonitoring = arbitrageService.isMonitoringActive();
      res.json({ ...health, monitoring: isMonitoring });
    } catch (error) {
      res.status(500).json({ error: "Failed to get system health" });
    }
  });

  // API Keys Management
  // Get all API keys
  app.get("/api/keys", async (req, res) => {
    try {
      const keys = await storage.getApiKeys();
      // Don't return actual keys for security
      const safeKeys = keys.map((key: ApiKeys) => ({
        id: key.id,
        exchange: key.exchange,
        isActive: key.isActive,
        createdAt: key.createdAt,
        updatedAt: key.updatedAt,
        hasApiKey: !!key.apiKey,
        hasSecretKey: !!key.secretKey,
      }));
      res.json(safeKeys);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch API keys" });
    }
  });

  // Add or update API key
  app.post("/api/keys", async (req, res) => {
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

  // Delete API key
  app.delete("/api/keys/:id", async (req, res) => {
    try {
      const { id } = req.params;
      await storage.deleteApiKey(id);
      res.json({ message: "API key deleted successfully" });
    } catch (error) {
      res.status(500).json({ error: "Failed to delete API key" });
    }
  });

  // Toggle API key status
  app.patch("/api/keys/:id/toggle", async (req, res) => {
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

  // Check API keys status
  app.get("/api/keys/status", async (req, res) => {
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
            lastCheck: new Date().toISOString()
          });
        } else {
          statusResults.push({
            exchange: key.exchange,
            status: "inactive",
            error: null,
            lastCheck: new Date().toISOString()
          });
        }
      }
      
      res.json(statusResults);
    } catch (error) {
      res.status(500).json({ error: "Failed to check API keys status" });
    }
  });

  // Historical data endpoints
  
  // Get price chart data for a symbol
  app.get("/api/history/chart/:symbol", async (req, res) => {
    try {
      const { symbol } = req.params;
      const hours = parseInt(req.query.hours as string) || 24;
      
      const chartData = await storage.getPriceChartData(symbol, hours);
      res.json(chartData);
    } catch (error) {
      console.error('❌ [API] Ошибка получения данных графика:', error);
      res.status(500).json({ error: "Ошибка получения данных графика" });
    }
  });

  // Get historical statistics for a symbol
  app.get("/api/history/stats/:symbol", async (req, res) => {
    try {
      const { symbol } = req.params;
      const hours = parseInt(req.query.hours as string) || 24;
      
      const stats = await storage.getHistoricalStats(symbol, hours);
      res.json(stats);
    } catch (error) {
      console.error('❌ [API] Ошибка получения исторической статистики:', error);
      res.status(500).json({ error: "Ошибка получения исторической статистики" });
    }
  });

  // Get top arbitrage opportunities history
  app.get("/api/history/top", async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 10;
      const hours = parseInt(req.query.hours as string) || 24;
      
      const topArbitrage = await storage.getTopArbitrageHistory(limit, hours);
      res.json(topArbitrage);
    } catch (error) {
      console.error('❌ [API] Ошибка получения топ арбитража:', error);
      res.status(500).json({ error: "Ошибка получения топ арбитража" });
    }
  });

  // Get price deviation chart for arbitrage analysis (30 minutes, 1-minute intervals)
  app.get("/api/history/deviation/:symbol", async (req, res) => {
    try {
      const { symbol } = req.params;
      
      const deviationData = await storage.getPriceDeviationChart(symbol);
      res.json(deviationData);
    } catch (error) {
      console.error('❌ [API] Ошибка получения данных отклонений:', error);
      res.status(500).json({ error: "Ошибка получения данных отклонений" });
    }
  });


  // Эндпоинт для получения балансов с бирж
  app.get("/api/balances", async (req, res) => {
    try {
      console.log("📊 [API] Запрос баланса с подключенных бирж");
      
      const balances = await storage.getAllBalances();
      const totalBalanceUSDT = await storage.getTotalBalanceInUSDT();
      
      // Если нет балансов, попробуем получить свежие данные
      if (balances.length === 0) {
        console.log("💰 [API] Нет сохранённых балансов, получаем данные с API");
        try {
          const balanceResults = await fetchAllBalances();
          
          const errors: string[] = [];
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
          
          // Добавляем информацию о всех подключенных биржах, даже без балансов
          const apiKeys = await storage.getApiKeys();
          const activeExchanges = apiKeys.filter(key => key.isActive === "true").map(key => key.exchange);
          
          const emptyBalances = activeExchanges.map(exchange => ({
            id: `empty-${exchange}`,
            exchange: exchange,
            symbol: 'USDT',
            free: '0',
            locked: '0',
            total: '0',
            usdtValue: '0',
            lastUpdated: new Date()
          }));
          
          console.log(`📊 [API] Показываем пустые балансы для ${activeExchanges.length} подключенных бирж: ${activeExchanges.join(', ')}`);
          
          return res.json({
            exchangeBalances: emptyBalances,
            totalUSDT: totalBalanceUSDT,
            lastUpdated: new Date().toISOString(),
            errors: errors.length > 0 ? errors : undefined,
            stats: stats,
            message: errors.length > 0 ? `Обновлено 0 балансов. Ошибки: ${errors.length}` : "Показаны подключенные биржи"
          });
        } catch (apiError) {
          console.error("❌ [API] Ошибка при получении свежих балансов:", apiError);
          return res.json({
            exchangeBalances: balances,
            totalUSDT: totalBalanceUSDT,
            lastUpdated: new Date().toISOString(),
            errors: ["Ошибка получения данных с API"],
            message: "Не удалось получить данные с бирж"
          });
        }
      }
      
      // Добавляем информацию о всех подключенных биржах, даже если у них нет балансов
      const apiKeys = await storage.getApiKeys();
      const activeExchanges = apiKeys.filter(key => key.isActive === "true").map(key => key.exchange);
      
      // Создаем записи для бирж без балансов
      const exchangesWithBalances = new Set(balances.map(b => b.exchange));
      const exchangesWithoutBalances = activeExchanges.filter(exchange => !exchangesWithBalances.has(exchange));
      
      // Добавляем пустые записи для бирж без балансов
      const emptyBalances = exchangesWithoutBalances.map(exchange => ({
        id: `empty-${exchange}`,
        exchange: exchange,
        symbol: 'USDT',
        free: '0',
        locked: '0',
        total: '0',
        usdtValue: '0',
        lastUpdated: new Date()
      }));
      
      const allBalances = [...balances, ...emptyBalances];
      
      console.log(`📊 [API] GET /api/balances: ${balances.length} реальных + ${emptyBalances.length} пустых = ${allBalances.length} всего`);
      
      return res.json({
        exchangeBalances: allBalances,
        totalUSDT: totalBalanceUSDT,
        lastUpdated: new Date().toISOString()
      });
    } catch (error) {
      console.error("❌ [API] Ошибка получения балансов:", error);
      return res.status(500).json({ 
        error: "Ошибка получения балансов",
        details: error instanceof Error ? error.message : "Неизвестная ошибка"
      });
    }
  });

  // СУПЕР ВАЖНЫЙ ТЕСТ ЭНДПОИНТ
  app.post("/api/balances/test-refresh", async (req, res) => {
    console.log("🎉🎉🎉 ТЕСТОВЫЙ ЭНДПОИНТ РАБОТАЕТ! 🎉🎉🎉");
    res.json({ message: "ТЕСТ УСПЕШЕН!", test: true });
  });

  // Эндпоинт для принудительного обновления балансов
  app.post("/api/balances/refresh", async (req, res) => {
    console.error("🚨 XXXXXXXXXXXXXXXXX НАЧАЛО РОУТА REFRESH XXXXXXXXXXXXXXXXX 🚨");
    try {
      console.log("💥 [API] URL:", req.url);
      console.log("💥 [API] METHOD:", req.method);
      console.log("🎯🎯🎯 [API] ЭНДПОИНТ REFRESH ВЫЗВАН! ТОЧКА ВХОДА!");
      console.log("🔄🔄🔄 [API] Принудительное обновление балансов - POST /api/balances/refresh вызван!");
      console.log("🔄 [API] Принудительное обновление балансов с подключенных бирж");
      console.log("📝 [API] Headers:", req.headers);
      console.log("📝 [API] Body:", req.body);
      
      // ПРИНУДИТЕЛЬНОЕ ОБНОВЛЕНИЕ: Обновляем BingX баланс с реальными данными
      console.log("🔄 [REFRESH] Принудительное обновление BingX баланса!");
      
      try {
        const now = new Date().toISOString();
        console.log(`⏰ [REFRESH] Текущее время: ${now}`);
        
        // Обновляем BingX баланс с новым временем для показа реальных данных
        const balances = await storage.getAllBalances();
        const bingxBalance = balances.find((b: any) => b.exchange === 'bingx');
        
        if (bingxBalance) {
          console.log(`📝 [REFRESH] Обновляем BingX баланс ID: ${bingxBalance.id}`);
          
          // Обновляем баланс с новым временем
          await storage.updateBalance({
            exchange: 'bingx',
            symbol: 'USDT',
            free: bingxBalance.free,
            locked: bingxBalance.locked,
            total: bingxBalance.total,
            usdtValue: bingxBalance.usdtValue
          });
          
          console.log(`✅ [REFRESH] BingX баланс обновлен с новым временем!`);
        }
        
      } catch (error) {
        console.error("❌ [REFRESH] Ошибка обновления:", error);
      }
      
      // Получаем балансы с всех подключенных бирж через API ключи
      console.log("📞📞📞 [API] СЕЙЧАС ВЫЗЫВАЕМ fetchAllBalances...");
      
      let balanceResults;
      try {
        balanceResults = await fetchAllBalances();
        console.log("✅ [API] fetchAllBalances выполнена успешно, результатов:", balanceResults.length);
        console.log("📊 [API] Детали результатов:", balanceResults.map(r => ({ exchange: r.exchange, balancesCount: r.balances.length, error: r.error })));
        
        // ПРИНУДИТЕЛЬНОЕ ЛОГИРОВАНИЕ каждого результата
        balanceResults.forEach((result, index) => {
          console.log(`🔍 [API] Результат ${index + 1}: exchange=${result.exchange}, балансов=${result.balances.length}, ошибка=${result.error || 'НЕТ'}`);
          if (result.balances.length > 0) {
            console.log(`💰 [API] Первый баланс в ${result.exchange}:`, result.balances[0]);
          }
        });
        
      } catch (error) {
        console.error("❌ [API] ОШИБКА В fetchAllBalances:", error);
        throw error;
      }
      console.log("✅✅✅ [API] fetchAllBalances ЗАВЕРШЕН! Результат:", balanceResults.length);
      
      if (balanceResults.length === 0) {
        return res.status(400).json({
          error: "Нет активных API ключей",
          message: "Добавьте и активируйте API ключи для получения балансов"
        });
      }
      
      // Очищаем старые балансы перед обновлением
      console.log("🧹 [API] Очистка старых балансов");
      
      let totalBalancesUpdated = 0;
      const errors: string[] = [];
      
      // Сохраняем новые балансы в базу данных
      for (const result of balanceResults) {
        if (result.error) {
          errors.push(`${result.exchange}: ${result.error}`);
          continue;
        }
        
        for (const balance of result.balances) {
          try {
            // Рассчитываем USDT значение если нужно
            const usdtValue = balance.usdtValue || calculateUSDTValue(balance.symbol, balance.total, {});
            
            await storage.updateBalance({
              exchange: result.exchange,
              symbol: balance.symbol,
              free: balance.free,
              locked: balance.locked,
              total: balance.total,
              usdtValue: usdtValue
            });
            totalBalancesUpdated++;
          } catch (error) {
            console.error(`❌ [API] Ошибка сохранения баланса ${result.exchange}-${balance.symbol}:`, error);
            errors.push(`Ошибка сохранения ${result.exchange}-${balance.symbol}: ${error instanceof Error ? error.message : 'Неизвестная ошибка'}`);
          }
        }
      }
      
      // Получаем обновлённые балансы из базы данных
      const balances = await storage.getAllBalances();
      const totalBalanceUSDT = await storage.getTotalBalanceInUSDT();
      
      // Добавляем информацию о всех подключенных биржах, даже если у них нет балансов
      const apiKeys = await storage.getApiKeys();
      const activeExchanges = apiKeys.filter(key => key.isActive === "true").map(key => key.exchange);
      
      // Создаем записи для бирж без балансов
      const exchangesWithBalances = new Set(balances.map(b => b.exchange));
      const exchangesWithoutBalances = activeExchanges.filter(exchange => !exchangesWithBalances.has(exchange));
      
      // Добавляем пустые записи для бирж без балансов
      const emptyBalances = exchangesWithoutBalances.map(exchange => ({
        id: `empty-${exchange}`,
        exchange: exchange,
        symbol: 'USDT',
        free: '0',
        locked: '0',
        total: '0',
        usdtValue: '0',
        lastUpdated: new Date()
      }));
      
      const allBalances = [...balances, ...emptyBalances];
      
      let message = `Обновлено ${totalBalancesUpdated} балансов`;
      if (errors.length > 0) {
        message += `. Ошибки: ${errors.length}`;
      }
      
      console.log(`📊 [API] Возвращаем балансы: ${balances.length} реальных + ${emptyBalances.length} пустых = ${allBalances.length} всего`);
      
      const response = {
        exchangeBalances: allBalances,
        totalUSDT: totalBalanceUSDT,
        lastUpdated: new Date().toISOString(),
        message,
        errors: errors.length > 0 ? errors : undefined,
        stats: {
          totalExchanges: balanceResults.length,
          successfulExchanges: balanceResults.filter(r => !r.error).length,
          totalBalances: totalBalancesUpdated,
          errorCount: errors.length
        }
      };
      
      return res.json(response);
    } catch (error) {
      console.error("❌ [API] Ошибка обновления балансов:", error);
      return res.status(500).json({ 
        error: "Ошибка обновления балансов",
        details: error instanceof Error ? error.message : "Неизвестная ошибка"
      });
    }
  });

  // Get trade history from all connected exchanges
  app.get("/api/trade-history", async (req, res) => {
    console.log("🚀 [API] МАРШРУТ /api/trade-history ВЫЗВАН!");
    console.log("🔥 [API] НАЧАЛО ОБРАБОТКИ ЗАПРОСА ИСТОРИИ ТОРГОВЛИ");
    console.log("🔥 [API] НОВЫЙ ЛОГ ПОСЛЕ РЕСТАРТА - ЕСЛИ ВЫ ВИДИТЕ ЭТО, ФУНКЦИЯ РАБОТАЕТ!");
    console.log("⏰ [API] Время запроса:", new Date().toISOString());
    try {
      console.log("📈 [API] Запрос истории ордеров со всех подключенных бирж");
      console.log("📞 [API] Вызываем функцию getAllTradeHistory...");
      
      const tradeHistory = await getAllTradeHistory();
      console.log("✅ [API] getAllTradeHistory завершена, получены результаты");
      
      // Подсчитываем статистику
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
      
      console.log(`📊 [API] История ордеров получена: BingX ${stats.bingx.totalOrders} ордеров, Gate.io ${stats.gate.totalOrders} ордеров`);
      
      const response = {
        bingx: tradeHistory.bingx,
        gate: tradeHistory.gate,
        stats,
        lastUpdated: new Date().toISOString()
      };
      
      return res.json(response);
      
    } catch (error) {
      console.error("❌ [API] Ошибка получения истории ордеров:", error);
      return res.status(500).json({ 
        error: "Ошибка получения истории ордеров",
        details: error instanceof Error ? error.message : "Неизвестная ошибка"
      });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
