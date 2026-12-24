import React from 'react';
import { ChevronDown, Sparkles, Zap, Brain, Archive } from 'lucide-react';
import { FALLBACK_GEMINI_MODELS, type GeminiModelId, type DynamicGeminiModel } from '../services/geminiService';

interface ModelSwitcherProps {
  currentModel: GeminiModelId;
  onModelChange: (model: GeminiModelId) => void;
  compact?: boolean;
  showInHeader?: boolean;
  models?: DynamicGeminiModel[]; // Dynamic list from fetchAvailableModels; falls back to FALLBACK_GEMINI_MODELS
}

const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;

function isNearEOL(model: DynamicGeminiModel): boolean {
  if (model.deprecated || !model.deprecationDate) return false;
  const ninetyDaysFromNow = new Date(Date.now() + NINETY_DAYS_MS);
  return new Date(model.deprecationDate) <= ninetyDaysFromNow;
}

function formatRetirementDate(isoDate: string): string {
  const d = new Date(isoDate);
  return `${d.getMonth() + 1}/${d.getFullYear()}`;
}

export function ModelSwitcher({
  currentModel,
  onModelChange,
  compact = false,
  showInHeader = false,
  models,
}: ModelSwitcherProps) {
  const modelList = models && models.length > 0 ? models : FALLBACK_GEMINI_MODELS;

  const getModelIcon = (modelId: string) => {
    if (modelId.includes('pro')) return <Brain className="w-4 h-4" />;
    if (modelId.includes('lite')) return <Zap className="w-4 h-4" />;
    if (modelId.includes('2.0')) return <Archive className="w-4 h-4" />;
    return <Sparkles className="w-4 h-4" />;
  };

  const currentModelData = modelList.find(m => m.id === currentModel);

  if (showInHeader) {
    // Compact dropdown for header bar
    return (
      <div className="relative inline-block">
        <select
          value={currentModel}
          onChange={(e) => onModelChange(e.target.value as GeminiModelId)}
          aria-label="AI 모델"
          className="appearance-none bg-surface border border-line rounded-lg pl-3 pr-8 h-11 max-w-[9.5rem] text-sm text-ink-soft hover:bg-surface focus:outline-none focus:ring-2 focus:ring-court cursor-pointer transition-colors"
        >
          {modelList.map((model) => (
            <option key={model.id} value={model.id} disabled={model.deprecated}>
              {model.name}
              {isNearEOL(model) ? ` ⚠️` : ''}
              {model.deprecated ? ' (종료됨)' : ''}
            </option>
          ))}
        </select>
        <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 text-ink-mute pointer-events-none" />
      </div>
    );
  }

  if (compact) {
    // Button-based selection with visual feedback and status badges
    return (
      <div className="space-y-2">
        {modelList.map((model) => {
          const isSelected = model.id === currentModel;
          const isDeprecated = !!model.deprecated;
          const nearEOL = isNearEOL(model);

          return (
            <button
              key={model.id}
              onClick={() => onModelChange(model.id)}
              disabled={isDeprecated}
              className={`
                w-full flex items-center gap-3 p-3 rounded-lg border transition-all
                ${isSelected
                  ? 'bg-court-tint border-court text-ink'
                  : isDeprecated
                    ? 'bg-surface border-line text-ink-mute cursor-not-allowed'
                    : 'bg-surface border-line text-ink-soft hover:bg-surface hover:border-line-strong'
                }
              `}
            >
              <div className={isSelected ? 'text-court' : isDeprecated ? 'text-ink-mute' : 'text-ink-mute'}>
                {getModelIcon(model.id)}
              </div>
              <div className="flex-1 text-left">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-medium">{model.name}</span>
                  {model.recommended && !isDeprecated && (
                    <span className="text-xs px-1.5 py-0.5 bg-court-tint text-court rounded">
                      추천
                    </span>
                  )}
                  {nearEOL && model.deprecationDate && (
                    <span className="text-xs px-1.5 py-0.5 bg-warn-tint text-warn rounded">
                      {formatRetirementDate(model.deprecationDate)} 종료
                    </span>
                  )}
                  {isDeprecated && (
                    <span className="text-xs px-1.5 py-0.5 bg-warn-tint text-warn rounded">
                      종료됨
                    </span>
                  )}
                </div>
                <p className="text-xs text-ink-mute mt-0.5">{model.description}</p>
              </div>
              {isSelected && (
                <div className="w-2 h-2 bg-court rounded-full" />
              )}
            </button>
          );
        })}
      </div>
    );
  }

  // Full dropdown with current selection display
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-ink-soft">
        AI Model
      </label>
      <div className="relative">
        <select
          value={currentModel}
          onChange={(e) => onModelChange(e.target.value as GeminiModelId)}
          className="w-full appearance-none bg-surface border border-line rounded-lg pl-4 pr-10 py-2.5 text-ink focus:outline-none focus:ring-2 focus:ring-court cursor-pointer"
        >
          {modelList.map((model) => (
            <option
              key={model.id}
              value={model.id}
              disabled={model.deprecated}
            >
              {model.name}
              {isNearEOL(model) && model.deprecationDate
                ? ` — ${model.description} ⚠️ Retiring ${formatRetirementDate(model.deprecationDate)}`
                : ` - ${model.description}`}
              {model.deprecated ? ' (Deprecated)' : ''}
            </option>
          ))}
        </select>
        <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-ink-mute pointer-events-none" />
      </div>
      {currentModelData && (
        <p className="text-xs text-ink-mute">
          {currentModelData.description}
          {isNearEOL(currentModelData) && currentModelData.deprecationDate && (
            <span className="ml-2 text-warn">
              ⚠️ Retiring {formatRetirementDate(currentModelData.deprecationDate)}
            </span>
          )}
        </p>
      )}
    </div>
  );
}
