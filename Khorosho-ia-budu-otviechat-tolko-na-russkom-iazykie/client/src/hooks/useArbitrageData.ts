import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import type { 
  ArbitrageOpportunity, 
  ArbitrageStats, 
  ConnectionStatus, 
  SystemHealth 
} from '@/types/arbitrage';

export function useArbitrageOpportunities() {
  return useQuery<ArbitrageOpportunity[]>({
    queryKey: ['/api/arbitrage/opportunities'],
    // Отключаем HTTP polling - используем только WebSocket
    refetchInterval: false,
    staleTime: Infinity, // Данные всегда актуальны через WebSocket
    gcTime: 30000, // Держим данные дольше
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    networkMode: 'online',
    structuralSharing: true,
  });
}

export function useArbitrageStats() {
  return useQuery<ArbitrageStats>({
    queryKey: ['/api/arbitrage/stats'],
    refetchInterval: 2000, // Быстрее обновляем статистику для реального времени
    staleTime: 1000, // Меньше кэша для более свежих данных
  });
}

export function useConnectionStatus() {
  return useQuery<ConnectionStatus>({
    queryKey: ['/api/arbitrage/status'],
    refetchInterval: 1000, // Быстрее проверяем статус соединения
    staleTime: 500,
  });
}

export function useSystemHealth() {
  return useQuery<SystemHealth>({
    queryKey: ['/api/arbitrage/health'],
    refetchInterval: 1500, // Еще быстрее для мониторинга здоровья системы
    staleTime: 500,
  });
}

export function useArbitrageControls() {
  const queryClient = useQueryClient();

  const stopMonitoring = useMutation({
    mutationFn: () => apiRequest('POST', '/api/arbitrage/stop'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/arbitrage'] });
    },
  });

  const startMonitoring = useMutation({
    mutationFn: () => apiRequest('POST', '/api/arbitrage/start'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/arbitrage'] });
    },
  });

  const forceRefresh = useMutation({
    mutationFn: () => apiRequest('POST', '/api/arbitrage/refresh'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/arbitrage'] });
    },
  });

  return {
    stopMonitoring,
    startMonitoring,
    forceRefresh,
  };
}

interface ApiKeyStatus {
  exchange: string;
  status: 'connected' | 'error' | 'inactive';
  error: string | null;
  lastCheck: string;
}

export function useApiKeysStatus() {
  return useQuery<ApiKeyStatus[]>({
    queryKey: ['/api/keys/status'],
    refetchInterval: 30000, // Check every 30 seconds
    staleTime: 25000, // Consider stale after 25 seconds
  });
}
