import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Settings, Key, Trash2, Power, PowerOff } from "lucide-react";

interface ApiKey {
  id: string;
  exchange: string;
  isActive: string;
  createdAt: string;
  updatedAt: string;
  hasApiKey: boolean;
  hasSecretKey: boolean;
}

export function ApiKeysDialog() {
  const [open, setOpen] = useState(false);
  const [exchange, setExchange] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [secretKey, setSecretKey] = useState("");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: apiKeys, isLoading } = useQuery<ApiKey[]>({
    queryKey: ['/api/keys'],
    enabled: open,
  });

  const saveApiKeyMutation = useMutation({
    mutationFn: (data: { exchange: string; apiKey: string; secretKey: string; isActive: string }) =>
      apiRequest("POST", "/api/keys", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/keys'] });
      setExchange("");
      setApiKey("");
      setSecretKey("");
      toast({
        title: "Успешно",
        description: "API ключ сохранен",
      });
    },
    onError: () => {
      toast({
        title: "Ошибка",
        description: "Не удалось сохранить API ключ",
        variant: "destructive",
      });
    },
  });

  const deleteApiKeyMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest("DELETE", `/api/keys/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/keys'] });
      toast({
        title: "Успешно",
        description: "API ключ удален",
      });
    },
    onError: () => {
      toast({
        title: "Ошибка",
        description: "Не удалось удалить API ключ",
        variant: "destructive",
      });
    },
  });

  const toggleApiKeyMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest("PATCH", `/api/keys/${id}/toggle`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/keys'] });
      toast({
        title: "Успешно",
        description: "Статус API ключа изменен",
      });
    },
    onError: () => {
      toast({
        title: "Ошибка",
        description: "Не удалось изменить статус API ключа",
        variant: "destructive",
      });
    },
  });

  const handleSave = () => {
    if (!exchange || !apiKey || !secretKey) {
      toast({
        title: "Ошибка",
        description: "Все поля обязательны для заполнения",
        variant: "destructive",
      });
      return;
    }

    saveApiKeyMutation.mutate({
      exchange,
      apiKey,
      secretKey,
      isActive: "true",
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button 
          className="cyber-button px-4 py-2 text-sm font-semibold"
          data-testid="button-api-settings"
        >
          <Settings className="w-4 h-4 mr-2" />
          НАСТРОЙКИ API
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[600px] bg-background border border-neon-cyan/30">
        <DialogHeader>
          <DialogTitle className="text-neon-cyan flex items-center gap-2">
            <Key className="w-5 h-5" />
            Управление API ключами
          </DialogTitle>
          <DialogDescription className="text-cyber-light">
            Добавьте API ключи для торговли и отслеживания баланса
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-6">
          {/* Add new API key form */}
          <div className="space-y-4 p-4 border border-neon-cyan/20 rounded-lg bg-background/50">
            <h3 className="text-lg font-semibold text-neon-cyan">Добавить новый API ключ</h3>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="exchange" className="text-cyber-light">Биржа</Label>
                <Select value={exchange} onValueChange={setExchange}>
                  <SelectTrigger className="bg-background border-neon-cyan/30">
                    <SelectValue placeholder="Выберите биржу" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="bingx">BingX</SelectItem>
                    <SelectItem value="gate">Gate.io</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="apiKey" className="text-cyber-light">API Key</Label>
                <Input
                  id="apiKey"
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="Введите API ключ"
                  className="bg-background border-neon-cyan/30"
                />
              </div>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="secretKey" className="text-cyber-light">Secret Key</Label>
              <Input
                id="secretKey"
                type="password"
                value={secretKey}
                onChange={(e) => setSecretKey(e.target.value)}
                placeholder="Введите секретный ключ"
                className="bg-background border-neon-cyan/30"
              />
            </div>
            
            <Button 
              onClick={handleSave} 
              disabled={saveApiKeyMutation.isPending}
              className="cyber-button w-full"
            >
              {saveApiKeyMutation.isPending ? "Сохраняем..." : "Сохранить API ключ"}
            </Button>
          </div>

          {/* Existing API keys */}
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-neon-cyan">Существующие API ключи</h3>
            
            {isLoading ? (
              <div className="text-center py-4 text-cyber-light">Загрузка...</div>
            ) : apiKeys && apiKeys.length > 0 ? (
              <div className="space-y-3">
                {apiKeys.map((key) => (
                  <div 
                    key={key.id} 
                    className="flex items-center justify-between p-4 border border-neon-cyan/20 rounded-lg bg-background/30"
                  >
                    <div className="flex items-center space-x-4">
                      <div className={`w-3 h-3 rounded-full ${key.isActive === "true" ? "bg-neon-green" : "bg-red-500"}`} />
                      <div>
                        <div className="font-semibold text-white capitalize">
                          {key.exchange === "bingx" ? "BingX" : "Gate.io"}
                        </div>
                        <div className="text-sm text-cyber-light">
                          Создан: {new Date(key.createdAt).toLocaleDateString()}
                        </div>
                      </div>
                      <div className="text-sm text-cyber-light">
                        {key.hasApiKey && key.hasSecretKey ? "Ключи настроены" : "Неполные данные"}
                      </div>
                    </div>
                    
                    <div className="flex items-center space-x-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => toggleApiKeyMutation.mutate(key.id)}
                        disabled={toggleApiKeyMutation.isPending}
                        className="border-neon-cyan/30 hover:bg-neon-cyan/20"
                      >
                        {key.isActive === "true" ? 
                          <PowerOff className="w-4 h-4" /> : 
                          <Power className="w-4 h-4" />
                        }
                      </Button>
                      
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => deleteApiKeyMutation.mutate(key.id)}
                        disabled={deleteApiKeyMutation.isPending}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8 text-cyber-light">
                Нет добавленных API ключей
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}