import { useEffect, useState, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { ArbitrageOpportunity, ArbitrageStats } from '@/types/arbitrage';

interface WebSocketMessage {
  type: 'arbitrage_data' | 'arbitrage_stats' | 'subscribed' | 'pong';
  data?: any;
  message?: string;
  timestamp: string;
  count?: number;
}

interface WebSocketHookOptions {
  enabled?: boolean;
  reconnectInterval?: number;
  maxReconnectAttempts?: number;
}

export function useWebSocket(options: WebSocketHookOptions = {}) {
  const {
    enabled = true,
    reconnectInterval = 3000,
    maxReconnectAttempts = 10
  } = options;

  const [isConnected, setIsConnected] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'disconnected' | 'error'>('disconnected');
  const [lastMessage, setLastMessage] = useState<WebSocketMessage | null>(null);
  
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const queryClient = useQueryClient();

  const connect = () => {
    if (!enabled || wsRef.current?.readyState === WebSocket.OPEN) return;

    try {
      setConnectionStatus('connecting');
      // For Replit development - use the current page URL but with WebSocket protocol
      const wsUrl = window.location.protocol === 'https:' 
        ? `wss://${window.location.host}/ws/arbitrage`
        : `ws://${window.location.host}/ws/arbitrage`;
      
      console.log('📡 [WebSocket] Попытка подключения к:', wsUrl);
      wsRef.current = new WebSocket(wsUrl);

      wsRef.current.onopen = () => {
        console.log('📡 [WebSocket] Подключение установлено');
        setIsConnected(true);
        setConnectionStatus('connected');
        reconnectAttemptsRef.current = 0;

        // Subscribe to updates
        wsRef.current?.send(JSON.stringify({ 
          type: 'subscribe',
          timestamp: new Date().toISOString()
        }));
      };

      wsRef.current.onmessage = (event) => {
        try {
          const message: WebSocketMessage = JSON.parse(event.data);
          setLastMessage(message);

          switch (message.type) {
            case 'arbitrage_data':
              // Update React Query cache with fresh data
              if (message.data && Array.isArray(message.data)) {
                queryClient.setQueryData(
                  ['/api/arbitrage/opportunities'],
                  message.data
                );
                console.log(`📊 [WebSocket] Получено ${message.data.length} арбитражных возможностей`);
              }
              break;

            case 'arbitrage_stats':
              // Update stats cache
              if (message.data) {
                queryClient.setQueryData(
                  ['/api/arbitrage/stats'],
                  message.data
                );
              }
              break;

            case 'subscribed':
              console.log('✅ [WebSocket]', message.message);
              break;

            case 'pong':
              console.log('🏓 [WebSocket] Pong получен');
              break;
          }
        } catch (error) {
          console.error('📡 [WebSocket] Ошибка обработки сообщения:', error);
        }
      };

      wsRef.current.onclose = (event) => {
        console.log('📡 [WebSocket] Соединение закрыто:', event.code, event.reason);
        setIsConnected(false);
        setConnectionStatus('disconnected');

        // Attempt to reconnect if not manually closed
        if (event.code !== 1000 && reconnectAttemptsRef.current < maxReconnectAttempts) {
          scheduleReconnect();
        }
      };

      wsRef.current.onerror = (error) => {
        console.error('📡 [WebSocket] Ошибка соединения:', error);
        setConnectionStatus('error');
        
        if (reconnectAttemptsRef.current < maxReconnectAttempts) {
          scheduleReconnect();
        }
      };

    } catch (error) {
      console.error('📡 [WebSocket] Ошибка создания соединения:', error);
      setConnectionStatus('error');
      scheduleReconnect();
    }
  };

  const scheduleReconnect = () => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
    }

    reconnectAttemptsRef.current++;
    const delay = Math.min(reconnectInterval * reconnectAttemptsRef.current, 30000);
    
    console.log(`📡 [WebSocket] Попытка переподключения ${reconnectAttemptsRef.current}/${maxReconnectAttempts} через ${delay}ms`);
    
    reconnectTimeoutRef.current = setTimeout(() => {
      connect();
    }, delay);
  };

  const disconnect = () => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    if (wsRef.current) {
      wsRef.current.close(1000, 'Manual disconnect');
      wsRef.current = null;
    }

    setIsConnected(false);
    setConnectionStatus('disconnected');
  };

  const sendMessage = (message: any) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        ...message,
        timestamp: new Date().toISOString()
      }));
    }
  };

  const sendPing = () => {
    sendMessage({ type: 'ping' });
  };

  // Auto-connect on mount if enabled
  useEffect(() => {
    if (enabled) {
      connect();
    }

    return () => {
      disconnect();
    };
  }, [enabled]);

  // Ping every 30 seconds to keep connection alive
  useEffect(() => {
    if (!isConnected) return;

    const pingInterval = setInterval(() => {
      sendPing();
    }, 30000);

    return () => clearInterval(pingInterval);
  }, [isConnected]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      disconnect();
    };
  }, []);

  return {
    isConnected,
    connectionStatus,
    lastMessage,
    connect,
    disconnect,
    sendMessage,
    sendPing
  };
}