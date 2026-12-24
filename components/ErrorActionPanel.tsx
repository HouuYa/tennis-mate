import React, { useState } from 'react';
import { AlertTriangle, RefreshCw, Edit3 } from 'lucide-react';
import { GeminiApiKeySettings } from './GeminiApiKeySettings';
import { ModelSwitcher } from './ModelSwitcher';
import type { GeminiModelId, DynamicGeminiModel } from '../services/geminiService';

interface ErrorActionPanelProps {
  errorType: 'quota' | 'invalid_key' | 'network' | 'generic';
  errorMessage?: string;
  currentModel: GeminiModelId;
  onModelChange: (model: GeminiModelId) => void;
  onApiKeyUpdated: () => void;
  onRetry: () => void;
  models?: DynamicGeminiModel[]; // Dynamic model list for the inline switcher
}

export function ErrorActionPanel({
  errorType,
  errorMessage,
  currentModel,
  onModelChange,
  onApiKeyUpdated,
  onRetry,
  models,
}: ErrorActionPanelProps) {
  const [showModelSwitcher, setShowModelSwitcher] = useState(false);
  const [showApiKeySettings, setShowApiKeySettings] = useState(false);

  const getErrorConfig = () => {
    switch (errorType) {
      case 'quota':
        return {
          icon: <AlertTriangle className="w-5 h-5 text-warn" />,
          title: '사용 한도를 넘었습니다',
          description: '다른 모델로 바꾸거나 다른 API 키를 넣으세요.',
          bgColor: 'bg-warn-tint',
          borderColor: 'border-warn/30',
          showActions: true
        };
      case 'invalid_key':
        return {
          icon: <AlertTriangle className="w-5 h-5 text-danger" />,
          title: 'API 키가 맞지 않습니다',
          description: '키를 다시 확인하거나 새 키를 넣으세요.',
          bgColor: 'bg-danger-tint',
          borderColor: 'border-danger/30',
          showActions: true
        };
      case 'network':
        return {
          icon: <AlertTriangle className="w-5 h-5 text-warn" />,
          title: '연결하지 못했습니다',
          description: '인터넷 연결을 확인하고 다시 물어보세요.',
          bgColor: 'bg-warn-tint',
          borderColor: 'border-warn/30',
          showActions: false
        };
      default:
        return {
          icon: <AlertTriangle className="w-5 h-5 text-ink-mute" />,
          title: '답변을 받지 못했습니다',
          description: errorMessage || '잠시 뒤 다시 물어보세요.',
          bgColor: 'bg-sunken',
          borderColor: 'border-line-strong',
          showActions: false
        };
    }
  };

  const config = getErrorConfig();

  const handleModelSwitch = (newModel: GeminiModelId) => {
    setShowModelSwitcher(false);
    onModelChange(newModel);
    // Auto-retry after model switch
    setTimeout(() => onRetry(), 300);
  };

  const handleApiKeyUpdate = (hasKey: boolean) => {
    if (hasKey) {
      setShowApiKeySettings(false);
      onApiKeyUpdated();
      // Auto-retry after successful key update
      setTimeout(() => onRetry(), 300);
    }
  };

  return (
    <div className={`${config.bgColor} ${config.borderColor} border rounded-lg p-4 space-y-4 animate-in fade-in slide-in-from-top-2`}>
      {/* Header */}
      <div className="flex items-start gap-3">
        {config.icon}
        <div className="flex-1">
          <h3 className="font-semibold text-ink">{config.title}</h3>
          <p className="text-sm text-ink-soft mt-1">{config.description}</p>
        </div>
      </div>

      {/* Action Buttons */}
      {config.showActions && !showModelSwitcher && !showApiKeySettings && (
        <div className="space-y-2">
          <div className="flex gap-2">
            <button
              onClick={() => setShowModelSwitcher(true)}
              className="flex-1 flex items-center justify-center gap-2 px-2 h-11 bg-court hover:bg-court-deep text-white rounded-lg transition-colors text-sm font-medium"
            >
              <RefreshCw className="w-4 h-4" />
              모델 바꾸기
            </button>
            <button
              onClick={() => setShowApiKeySettings(true)}
              className="flex-1 flex items-center justify-center gap-2 px-2 h-11 bg-surface border border-line-strong text-ink hover:border-court rounded-lg transition-colors text-sm font-medium"
            >
              <Edit3 className="w-4 h-4" />
              키 바꾸기
            </button>
          </div>
        </div>
      )}

      {/* Model Switcher (inline) */}
      {showModelSwitcher && (
        <div className="space-y-2 animate-in fade-in slide-in-from-top-2">
          <div className="flex items-center justify-between">
            <p className="text-xs text-ink-mute font-medium">다른 모델을 고르세요</p>
            <button
              onClick={() => setShowModelSwitcher(false)}
              className="h-11 px-2 text-sm text-ink-mute hover:text-ink"
            >
              취소
            </button>
          </div>
          <ModelSwitcher
            currentModel={currentModel}
            onModelChange={handleModelSwitch}
            compact={true}
            models={models}
          />
        </div>
      )}

      {/* API Key Settings (inline) */}
      {showApiKeySettings && (
        <div className="space-y-2 animate-in fade-in slide-in-from-top-2">
          <div className="flex items-center justify-between">
            <p className="text-xs text-ink-mute font-medium">새 API 키를 넣으세요</p>
            <button
              onClick={() => setShowApiKeySettings(false)}
              className="h-11 px-2 text-sm text-ink-mute hover:text-ink"
            >
              취소
            </button>
          </div>
          <GeminiApiKeySettings
            inline={true}
            onKeyUpdate={handleApiKeyUpdate}
            onClose={() => setShowApiKeySettings(false)}
          />
        </div>
      )}

      {/* Help Link */}
      {errorType === 'quota' && !showModelSwitcher && !showApiKeySettings && (
        <div className="pt-2 border-t border-line">
          <a
            href="https://aistudio.google.com/app/apikey"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block py-2 text-sm text-court underline"
          >
            Google AI Studio에서 새 키 만들기
          </a>
        </div>
      )}
    </div>
  );
}
