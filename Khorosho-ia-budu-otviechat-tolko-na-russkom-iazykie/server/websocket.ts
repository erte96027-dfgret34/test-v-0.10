import { WebSocketServer, WebSocket } from 'ws';
import { IncomingMessage } from 'http';
import { Server } from 'http';
import type { ArbitrageOpportunity } from '@shared/schema';

interface WebSocketConnection extends WebSocket {
  isAlive?: boolean;
  id?: string;
}

export class ArbitrageWebSocketServer {
  private wss: WebSocketServer;
  private connections = new Set<WebSocketConnection>();
  private lastData: ArbitrageOpportunity[] = [];

  constructor(server: Server) {
    this.wss = new WebSocketServer({ 
      server, 
      path: '/ws/arbitrage',
      perMessageDeflate: false,
      maxPayload: 100 * 1024 * 1024, // 100MB
      handleProtocols: (protocols, req) => {
        console.log('🔍 [WebSocket] Протоколы:', protocols);
        return false; // Accept any protocol
      }
    });

    this.wss.on('connection', this.handleConnection.bind(this));
    this.wss.on('error', (error) => {
      console.error('❌ [WebSocket] Ошибка сервера:', error);
    });
    this.wss.on('listening', () => {
      console.log('👂 [WebSocket] Сервер прослушивает подключения');
    });
    
    this.startHeartbeat();
    
    console.log('🚀 [WebSocket] Арбитражный WebSocket сервер запущен на /ws/arbitrage');
  }

  private verifyClient(info: { origin: string; secure: boolean; req: IncomingMessage }) {
    // Allow all connections in development
    return true;
  }

  private handleConnection(ws: WebSocketConnection, req: IncomingMessage) {
    ws.id = Math.random().toString(36).substring(7);
    ws.isAlive = true;
    
    this.connections.add(ws);
    console.log(`📱 [WebSocket] Новое подключение: ${ws.id} (всего: ${this.connections.size})`);
    console.log(`📱 [WebSocket] URL запроса: ${req.url}, Origin: ${req.headers.origin}`);

    // Send welcome message
    this.sendToClient(ws, {
      type: 'subscribed',
      message: 'Подключение к арбитражным данным установлено',
      timestamp: new Date().toISOString()
    });

    // Send current data immediately
    if (this.lastData.length > 0) {
      this.sendToClient(ws, {
        type: 'arbitrage_data',
        data: this.lastData,
        timestamp: new Date().toISOString()
      });
    }

    ws.on('message', (data: string) => {
      try {
        const message = JSON.parse(data);
        this.handleMessage(ws, message);
      } catch (error) {
        console.error('📱 [WebSocket] Ошибка парсинга сообщения:', error);
      }
    });

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('close', () => {
      this.connections.delete(ws);
      console.log(`📱 [WebSocket] Соединение закрыто: ${ws.id} (осталось: ${this.connections.size})`);
    });

    ws.on('error', (error) => {
      console.error('📱 [WebSocket] Ошибка соединения:', error);
      this.connections.delete(ws);
    });
  }

  private handleMessage(ws: WebSocketConnection, message: any) {
    switch (message.type) {
      case 'ping':
        this.sendToClient(ws, { type: 'pong', timestamp: new Date().toISOString() });
        break;
      case 'subscribe':
        this.sendToClient(ws, { 
          type: 'subscribed', 
          message: 'Подписка на арбитражные данные активна',
          timestamp: new Date().toISOString()
        });
        break;
      default:
        console.log('📱 [WebSocket] Неизвестное сообщение:', message);
    }
  }

  private sendToClient(ws: WebSocketConnection, data: any) {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify(data));
      } catch (error) {
        console.error('📱 [WebSocket] Ошибка отправки данных клиенту:', error);
      }
    }
  }

  private startHeartbeat() {
    const interval = setInterval(() => {
      this.connections.forEach((ws) => {
        if (ws.isAlive === false) {
          this.connections.delete(ws);
          return ws.terminate();
        }

        ws.isAlive = false;
        ws.ping();
      });
    }, 30000); // Каждые 30 секунд

    this.wss.on('close', () => {
      clearInterval(interval);
    });
  }

  // Отправить данные всем подключенным клиентам
  public broadcast(data: ArbitrageOpportunity[]) {
    console.log(`🔍 [WebSocket] broadcast вызван с ${data.length} возможностями, подключено ${this.connections.size} клиентов`);
    
    if (data.length === 0) {
      console.log(`⚠️ [WebSocket] Пропуск отправки - пустой массив данных`);
      return;
    }

    this.lastData = data;
    const message = {
      type: 'arbitrage_data',
      data: data, // Send all opportunities
      timestamp: new Date().toISOString(),
      count: data.length
    };

    let sentCount = 0;
    this.connections.forEach((ws) => {
      if (ws.readyState === WebSocket.OPEN) {
        this.sendToClient(ws, message);
        sentCount++;
      } else {
        this.connections.delete(ws);
      }
    });

    if (sentCount > 0) {
      console.log(`📡 [WebSocket] Данные отправлены ${sentCount} клиентам (${data.length} возможностей)`);
    } else {
      console.log(`⚠️ [WebSocket] Данные НЕ отправлены - нет активных клиентов (всего подключений: ${this.connections.size})`);
    }
  }

  // Отправить статистику
  public broadcastStats(stats: any) {
    const message = {
      type: 'arbitrage_stats',
      data: stats,
      timestamp: new Date().toISOString()
    };

    let sentCount = 0;
    this.connections.forEach((ws) => {
      if (ws.readyState === WebSocket.OPEN) {
        this.sendToClient(ws, message);
        sentCount++;
      }
    });

    if (sentCount > 0) {
      console.log(`📊 [WebSocket] Статистика отправлена ${sentCount} клиентам`);
    }
  }

  public getConnectionCount(): number {
    return this.connections.size;
  }
}