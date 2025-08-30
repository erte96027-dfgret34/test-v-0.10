import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Settings, Eye, EyeOff, Key, TestTube, AlertCircle, CheckCircle, X } from 'lucide-react';
import { HolographicPanel } from '@/components/HolographicPanel';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useToast } from '@/hooks/use-toast';

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const apiKeyFormSchema = z.object({
  bingxApiKey: z.string().min(20, 'BingX API ключ должен содержать минимум 20 символов'),
  bingxSecretKey: z.string().min(20, 'BingX секретный ключ должен содержать минимум 20 символов'),
  gateApiKey: z.string().min(20, 'Gate.io API ключ должен содержать минимум 20 символов'),
  gateSecretKey: z.string().min(20, 'Gate.io секретный ключ должен содержать минимум 20 символов'),
});

type ApiKeyFormData = z.infer<typeof apiKeyFormSchema>;

export function ApiKeyModal({ isOpen, onClose }: ApiKeyModalProps) {
  const [showSecrets, setShowSecrets] = useState(false);
  const [testingKeys, setTestingKeys] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const form = useForm<ApiKeyFormData>({
    resolver: zodResolver(apiKeyFormSchema),
    defaultValues: {
      bingxApiKey: '',
      bingxSecretKey: '',
      gateApiKey: '',
      gateSecretKey: '',
    }
  });

  // Загрузка текущих API ключей
  const { data: existingKeys } = useQuery({
    queryKey: ['/api/keys'],
    enabled: isOpen,
  });

  // Мутация для сохранения ключей
  const saveMutation = useMutation({
    mutationFn: async (data: ApiKeyFormData) => {
      const promises = [
        fetch('/api/keys', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            exchange: 'bingx',
            apiKey: data.bingxApiKey,
            secretKey: data.bingxSecretKey,
            isActive: 'true'
          })
        }),
        fetch('/api/keys', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            exchange: 'gate',
            apiKey: data.gateApiKey,
            secretKey: data.gateSecretKey,
            isActive: 'true'
          })
        })
      ];

      const responses = await Promise.all(promises);
      return responses.map(r => r.json());
    },
    onSuccess: () => {
      toast({
        title: "✅ API ключи сохранены",
        description: "Ключи успешно добавлены в систему",
      });
      queryClient.invalidateQueries({ queryKey: ['/api/keys'] });
      queryClient.invalidateQueries({ queryKey: ['/api/balances'] });
      onClose();
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "❌ Ошибка сохранения",
        description: error instanceof Error ? error.message : "Не удалось сохранить API ключи",
      });
    }
  });

  // Тестирование соединения
  const testConnection = async () => {
    const values = form.getValues();
    setTestingKeys(true);

    try {
      const testPromises = [
        fetch('/api/keys/test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            exchange: 'bingx',
            apiKey: values.bingxApiKey,
            secretKey: values.bingxSecretKey
          })
        }),
        fetch('/api/keys/test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            exchange: 'gate',
            apiKey: values.gateApiKey,
            secretKey: values.gateSecretKey
          })
        })
      ];

      const responses = await Promise.all(testPromises);
      const results = await Promise.all(responses.map(r => r.json()));
      
      const allSuccessful = results.every(r => r.success);
      
      if (allSuccessful) {
        toast({
          title: "🎉 Соединение успешно!",
          description: "Все API ключи работают корректно",
        });
      } else {
        toast({
          variant: "destructive",
          title: "⚠️ Проблемы с ключами",
          description: "Некоторые API ключи неверные или неактивные",
        });
      }
    } catch (error) {
      toast({
        variant: "destructive",
        title: "❌ Ошибка тестирования",
        description: "Не удалось проверить соединение",
      });
    } finally {
      setTestingKeys(false);
    }
  };

  const onSubmit = (data: ApiKeyFormData) => {
    saveMutation.mutate(data);
  };

  // Заполнение формы существующими ключами при загрузке
  React.useEffect(() => {
    if (existingKeys && Array.isArray(existingKeys)) {
      const bingxKey = existingKeys.find(k => k.exchange === 'bingx');
      const gateKey = existingKeys.find(k => k.exchange === 'gate');
      
      if (bingxKey || gateKey) {
        form.reset({
          bingxApiKey: bingxKey?.apiKey || '',
          bingxSecretKey: bingxKey?.secretKey || '',
          gateApiKey: gateKey?.apiKey || '',
          gateSecretKey: gateKey?.secretKey || '',
        });
      }
    }
  }, [existingKeys, form]);

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto bg-cyber-dark border-neon-cyan">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-2xl text-neon-cyan">
            <Settings className="w-6 h-6" />
            Управление API ключами
          </DialogTitle>
          <DialogDescription className="text-cyan-400">
            Добавьте API ключи от бирж BingX и Gate.io для получения балансов аккаунтов
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Инструкция по получению ключей */}
          <HolographicPanel className="p-4 border-blue-500/50 bg-blue-500/10">
            <div className="flex items-start gap-3">
              <Key className="w-5 h-5 text-blue-400 flex-shrink-0 mt-1" />
              <div>
                <h4 className="text-blue-300 font-semibold mb-2">Как получить API ключи:</h4>
                <div className="space-y-2 text-blue-200/80 text-sm">
                  <div>
                    <strong>BingX:</strong> 
                    <span className="ml-2">Профиль → API Management → Create API Key</span>
                    <br />
                    <span className="text-blue-300 text-xs">
                      ⚠️ Включите права "Futures Trading" для получения балансов
                    </span>
                  </div>
                  <div>
                    <strong>Gate.io:</strong>
                    <span className="ml-2">API Keys → Create API Key</span>
                    <br />
                    <span className="text-blue-300 text-xs">
                      ⚠️ Включите права "Futures" для доступа к фьючерсным балансам
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </HolographicPanel>

          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            {/* BingX API Keys */}
            <HolographicPanel className="p-6">
              <h3 className="text-xl font-semibold text-orange-300 mb-4 flex items-center gap-2">
                <div className="w-8 h-8 rounded bg-orange-500/20 flex items-center justify-center">
                  <span className="text-orange-300 font-bold text-sm">BX</span>
                </div>
                BingX API
              </h3>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="bingxApiKey" className="text-cyan-300">API Key</Label>
                  <Input
                    id="bingxApiKey"
                    type={showSecrets ? "text" : "password"}
                    placeholder="Введите BingX API Key"
                    className="cyber-input"
                    data-testid="input-bingx-api-key"
                    {...form.register('bingxApiKey')}
                  />
                  {form.formState.errors.bingxApiKey && (
                    <p className="text-red-400 text-xs">{form.formState.errors.bingxApiKey.message}</p>
                  )}
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="bingxSecretKey" className="text-cyan-300">Secret Key</Label>
                  <Input
                    id="bingxSecretKey"
                    type={showSecrets ? "text" : "password"}
                    placeholder="Введите BingX Secret Key"
                    className="cyber-input"
                    data-testid="input-bingx-secret-key"
                    {...form.register('bingxSecretKey')}
                  />
                  {form.formState.errors.bingxSecretKey && (
                    <p className="text-red-400 text-xs">{form.formState.errors.bingxSecretKey.message}</p>
                  )}
                </div>
              </div>
            </HolographicPanel>

            {/* Gate.io API Keys */}
            <HolographicPanel className="p-6">
              <h3 className="text-xl font-semibold text-purple-300 mb-4 flex items-center gap-2">
                <div className="w-8 h-8 rounded bg-purple-500/20 flex items-center justify-center">
                  <span className="text-purple-300 font-bold text-sm">GT</span>
                </div>
                Gate.io API
              </h3>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="gateApiKey" className="text-cyan-300">API Key</Label>
                  <Input
                    id="gateApiKey"
                    type={showSecrets ? "text" : "password"}
                    placeholder="Введите Gate.io API Key"
                    className="cyber-input"
                    data-testid="input-gate-api-key"
                    {...form.register('gateApiKey')}
                  />
                  {form.formState.errors.gateApiKey && (
                    <p className="text-red-400 text-xs">{form.formState.errors.gateApiKey.message}</p>
                  )}
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="gateSecretKey" className="text-cyan-300">Secret Key</Label>
                  <Input
                    id="gateSecretKey"
                    type={showSecrets ? "text" : "password"}
                    placeholder="Введите Gate.io Secret Key"
                    className="cyber-input"
                    data-testid="input-gate-secret-key"
                    {...form.register('gateSecretKey')}
                  />
                  {form.formState.errors.gateSecretKey && (
                    <p className="text-red-400 text-xs">{form.formState.errors.gateSecretKey.message}</p>
                  )}
                </div>
              </div>
            </HolographicPanel>

            {/* Действия */}
            <div className="flex flex-col sm:flex-row gap-4 justify-between">
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowSecrets(!showSecrets)}
                  className="cyber-button-outline"
                  data-testid="button-toggle-secrets"
                >
                  {showSecrets ? <EyeOff className="w-4 h-4 mr-2" /> : <Eye className="w-4 h-4 mr-2" />}
                  {showSecrets ? 'Скрыть' : 'Показать'} ключи
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={testConnection}
                  disabled={testingKeys || !form.formState.isValid}
                  className="cyber-button-outline"
                  data-testid="button-test-connection"
                >
                  <TestTube className={`w-4 h-4 mr-2 ${testingKeys ? 'animate-spin' : ''}`} />
                  {testingKeys ? 'Тестирую...' : 'Тест соединения'}
                </Button>
              </div>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={onClose}
                  className="cyber-button-outline"
                  data-testid="button-cancel"
                >
                  <X className="w-4 h-4 mr-2" />
                  Отмена
                </Button>

                <Button
                  type="submit"
                  disabled={saveMutation.isPending || !form.formState.isValid}
                  className="cyber-button"
                  data-testid="button-save-keys"
                >
                  {saveMutation.isPending ? (
                    <>
                      <div className="animate-spin w-4 h-4 mr-2 border-2 border-white/30 border-t-white rounded-full" />
                      Сохраняю...
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-4 h-4 mr-2" />
                      Сохранить ключи
                    </>
                  )}
                </Button>
              </div>
            </div>
          </form>

          {/* Предупреждение о безопасности */}
          <HolographicPanel className="p-4 border-yellow-500/50 bg-yellow-500/10">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-yellow-400 flex-shrink-0 mt-1" />
              <div>
                <h4 className="text-yellow-300 font-semibold mb-1">Безопасность</h4>
                <p className="text-yellow-200/80 text-sm">
                  API ключи хранятся в зашифрованном виде. Убедитесь, что вы создали ключи только с правами на чтение балансов, 
                  без права на торговлю или вывод средств.
                </p>
              </div>
            </div>
          </HolographicPanel>
        </div>
      </DialogContent>
    </Dialog>
  );
}