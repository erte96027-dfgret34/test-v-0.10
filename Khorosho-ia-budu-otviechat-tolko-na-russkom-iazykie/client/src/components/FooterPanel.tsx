import React from "react";
import { HolographicPanel } from "./HolographicPanel";
import { useSystemHealth, useArbitrageControls, useApiKeysStatus } from "@/hooks/useArbitrageData";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Server, Clock, StopCircle, RefreshCw, Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import { ApiStatusIndicator } from "./ApiStatusIndicator";
import { ApiKeysDialog } from "./ApiKeysDialog";

export function FooterPanel() {
  const { data: health } = useSystemHealth();
  const { data: apiKeysStatus } = useApiKeysStatus();
  const { stopMonitoring, startMonitoring, forceRefresh } = useArbitrageControls();
  const { toast } = useToast();

  const handleEmergencyStop = async () => {
    try {
      await stopMonitoring.mutateAsync();
      toast({
        title: "Мониторинг остановлен",
        description: "Все API запросы приостановлены",
      });
    } catch (error) {
      toast({
        title: "Ошибка",
        description: "Не удалось остановить мониторинг",
        variant: "destructive",
      });
    }
  };

  const handleForceRefresh = async () => {
    try {
      await forceRefresh.mutateAsync();
      toast({
        title: "Данные обновлены",
        description: "Принудительное обновление выполнено",
      });
    } catch (error) {
      toast({
        title: "Ошибка",
        description: "Не удалось обновить данные",
        variant: "destructive",
      });
    }
  };

  const handleRestart = async () => {
    try {
      await startMonitoring.mutateAsync();
      toast({
        title: "Мониторинг запущен",
        description: "API запросы возобновлены",
      });
    } catch (error) {
      toast({
        title: "Ошибка",
        description: "Не удалось запустить мониторинг",
        variant: "destructive",
      });
    }
  };

  return (
    <HolographicPanel className="m-4 mt-6">
      <div className="flex flex-col lg:flex-row justify-between items-center gap-4">
        <div className="flex items-center space-x-6 text-sm">
          <div className="flex flex-col space-y-1" data-testid="bingx-status">
            <ApiStatusIndicator
              exchange="BingX"
              isConnected={health?.bingx || false}
              hasApiKey={apiKeysStatus?.some(key => key.exchange === "bingx") || false}
              isApiKeyActive={apiKeysStatus?.find(key => key.exchange === "bingx")?.status === "connected"}
              error={apiKeysStatus?.find(key => key.exchange === "bingx")?.error}
            />
            {health?.bingxCoins !== undefined && (
              <div className="text-xs text-cyber-light ml-6">
                Монет: {health.bingxCoins} | Пинг: {health.bingxPing || 0}мс
              </div>
            )}
          </div>
          
          <div className="flex flex-col space-y-1" data-testid="gate-status">
            <ApiStatusIndicator
              exchange="Gate.io"
              isConnected={health?.gate || false}
              hasApiKey={apiKeysStatus?.some(key => key.exchange === "gate") || false}
              isApiKeyActive={apiKeysStatus?.find(key => key.exchange === "gate")?.status === "connected"}
              error={apiKeysStatus?.find(key => key.exchange === "gate")?.error}
            />
            {health?.gateCoins !== undefined && (
              <div className="text-xs text-cyber-light ml-6">
                Монет: {health.gateCoins} | Пинг: {health.gatePing || 0}мс
              </div>
            )}
          </div>
          

          <div className="flex items-center space-x-2" data-testid="monitoring-status">
            <span>Мониторинг:</span>
            <span className={cn(
              "font-semibold",
              health?.monitoring ? "text-neon-green" : "text-neon-red"
            )}>
              {health?.monitoring ? "АКТИВЕН" : "ОСТАНОВЛЕН"}
            </span>
          </div>
        </div>
        
        <div className="flex items-center space-x-4">
          {health?.monitoring ? (
            <Button 
              className="bg-red-600 hover:bg-red-700 px-4 py-2 text-sm font-semibold transition-colors"
              onClick={handleEmergencyStop}
              disabled={stopMonitoring.isPending}
              data-testid="button-emergency-stop"
            >
              <StopCircle className="w-4 h-4 mr-2" />
              {stopMonitoring.isPending ? "ОСТАНАВЛИВАЮ..." : "СТОП"}
            </Button>
          ) : (
            <Button 
              className="cyber-button px-4 py-2 text-sm font-semibold"
              onClick={handleRestart}
              disabled={startMonitoring.isPending}
              data-testid="button-restart"
            >
              <RefreshCw className="w-4 h-4 mr-2" />
              {startMonitoring.isPending ? "ЗАПУСКАЮ..." : "ЗАПУСТИТЬ"}
            </Button>
          )}
          
          <Button 
            className="cyber-button px-4 py-2 text-sm font-semibold"
            onClick={handleForceRefresh}
            disabled={forceRefresh.isPending}
            data-testid="button-force-refresh"
          >
            <RefreshCw className={cn(
              "w-4 h-4 mr-2",
              forceRefresh.isPending && "animate-spin"
            )} />
            {forceRefresh.isPending ? "ОБНОВЛЯЮ..." : "ОБНОВИТЬ"}
          </Button>
          
          <ApiKeysDialog />
        </div>
      </div>
    </HolographicPanel>
  );
}
