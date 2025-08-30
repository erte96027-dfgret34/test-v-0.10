import React, { useState } from "react";
import { AlertCircle, CheckCircle, Wifi, WifiOff } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface ApiStatusIndicatorProps {
  exchange: string;
  isConnected: boolean;
  hasApiKey?: boolean;
  isApiKeyActive?: boolean;
  error?: string | null;
  className?: string;
}

export function ApiStatusIndicator({ 
  exchange, 
  isConnected, 
  hasApiKey = false,
  isApiKeyActive = false, 
  error,
  className 
}: ApiStatusIndicatorProps) {
  const [showErrorDialog, setShowErrorDialog] = useState(false);

  const getStatusDisplay = () => {
    if (hasApiKey && isApiKeyActive && isConnected) {
      return (
        <>
          <span className="text-neon-green font-semibold">АКТИВЕН</span>
          <span className="text-neon-green font-bold ml-2">API</span>
        </>
      );
    } else if (isConnected) {
      return <span className="text-neon-green font-semibold">АКТИВЕН</span>;
    } else {
      return <span className="text-neon-red font-semibold">НЕАКТИВЕН</span>;
    }
  };

  const getStatusIcon = () => {
    if (hasApiKey && isApiKeyActive && isConnected) {
      return <CheckCircle className="w-4 h-4 text-neon-green" />;
    } else if (isConnected) {
      return <Wifi className="w-4 h-4 text-neon-green" />;
    } else if (hasApiKey && error) {
      return (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <AlertCircle 
                className="w-4 h-4 text-neon-red cursor-pointer hover:text-red-400 transition-colors" 
                onClick={() => setShowErrorDialog(true)}
              />
            </TooltipTrigger>
            <TooltipContent>
              <p>Нажмите для просмотра деталей ошибки</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      );
    } else if (!hasApiKey && !isConnected) {
      return (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <AlertCircle 
                className="w-4 h-4 text-neon-yellow cursor-pointer hover:text-yellow-400 transition-colors" 
                onClick={() => setShowErrorDialog(true)}
              />
            </TooltipTrigger>
            <TooltipContent>
              <p>API ключи не добавлены</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      );
    } else {
      return <WifiOff className="w-4 h-4 text-neon-red" />;
    }
  };

  return (
    <>
      <div className={cn("flex items-center space-x-2", className)}>
        {getStatusIcon()}
        <span>{exchange} API:</span>
        {getStatusDisplay()}
      </div>

      <Dialog open={showErrorDialog} onOpenChange={setShowErrorDialog}>
        <DialogContent className="sm:max-w-[500px] bg-background border border-neon-red/30">
          <DialogHeader>
            <DialogTitle className="text-neon-red flex items-center gap-2">
              <AlertCircle className="w-5 h-5" />
              {hasApiKey ? `Ошибка подключения к ${exchange}` : `API ключи ${exchange} не добавлены`}
            </DialogTitle>
            <DialogDescription className="text-cyber-light">
              {hasApiKey ? "Детали ошибки API подключения" : "Информация о добавлении API ключей"}
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            {hasApiKey && error ? (
              <>
                <div className="p-4 border border-neon-red/20 rounded-lg bg-red-950/20">
                  <h4 className="font-semibold text-neon-red mb-2">Описание ошибки:</h4>
                  <p className="text-sm text-cyber-light break-words">{error}</p>
                </div>
                
                <div className="p-4 border border-neon-cyan/20 rounded-lg bg-background/30">
                  <h4 className="font-semibold text-neon-cyan mb-2">Возможные решения:</h4>
                  <ul className="text-sm text-cyber-light space-y-1">
                    <li>• Проверьте правильность API ключей</li>
                    <li>• Убедитесь, что ключи имеют необходимые права доступа</li>
                    <li>• Проверьте подключение к интернету</li>
                    <li>• Возможны временные проблемы на стороне биржи</li>
                  </ul>
                </div>
              </>
            ) : (
              <div className="p-4 border border-neon-cyan/20 rounded-lg bg-background/30">
                <h4 className="font-semibold text-neon-cyan mb-2">Как добавить API ключи:</h4>
                <ul className="text-sm text-cyber-light space-y-2">
                  <li>• Нажмите кнопку "НАСТРОЙКИ" в нижней панели</li>
                  <li>• Выберите биржу {exchange}</li>
                  <li>• Введите ваши API ключ и секретный ключ</li>
                  <li>• Сохраните настройки</li>
                </ul>
                <div className="mt-3 p-3 border border-yellow-500/20 rounded bg-yellow-950/20">
                  <p className="text-xs text-yellow-200">
                    <strong>Важно:</strong> API ключи нужны для торговли и получения баланса. 
                    Мониторинг цен работает без них.
                  </p>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}