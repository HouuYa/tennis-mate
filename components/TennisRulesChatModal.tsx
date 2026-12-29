import React, { useState, useRef, useEffect } from 'react';
import { X, Send, Loader, BookOpen, CheckCircle2, AlertCircle } from 'lucide-react';
import DOMPurify from 'dompurify';
import { getStoredApiKey, getStoredModel, withModelFallback } from '../services/geminiService';
import { useToast } from '../context/ToastContext';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { useTennisChat } from '../hooks/useTennisChat';
import { API_ERROR_KEYWORDS } from '../constants';
import { v4 as uuidv4 } from 'uuid';
import { supabase } from '../services/supabaseClient';
import { ErrorActionPanel } from './ErrorActionPanel';
import { ModelSwitcher } from './ModelSwitcher';
import { GeminiApiKeySettings } from './GeminiApiKeySettings';

interface ChatMessageSource {
  rule_id: string;
  source_file: string;
  similarity: number;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  sources?: ChatMessageSource[];
}

interface TennisRulesChatModalProps {
  onClose: () => void;
}

export const TennisRulesChatModal: React.FC<TennisRulesChatModalProps> = ({
  onClose,
}) => {
  const { showToast } = useToast();

  // Use custom hook for shared chat logic
  const {
    chatMessages,
    setChatMessages,
    currentModel,
    availableModels,
    setAvailableModels,
    lastError,
    setLastError,
    handleModelChange,
    handleApiKeyUpdated,
    handleRetry: hookHandleRetry,
    clearChat,
  } = useTennisChat();

  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [ruleDataStatus, setRuleDataStatus] = useState<{ loaded: boolean; count: number; checking: boolean }>({
    loaded: false,
    count: 0,
    checking: true,
  });
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const suggestedQuestions = [
    '서브할 때 발이 선을 밟으면 어떻게 되나요?',
    '타이브레이크는 어떻게 진행하나요?',
    '복식에서 리턴 순서를 바꿀 수 있나요?',
    '렛은 언제 선언하나요?',
  ];

  // Check rule data availability on mount
  useEffect(() => {
    const checkRuleData = async () => {
      try {
        const { count, error } = await supabase
          .from('tennis_rules')
          .select('*', { count: 'exact', head: true });

        if (error) {
          console.error('Error checking tennis rules:', error);
          setRuleDataStatus({ loaded: false, count: 0, checking: false });
        } else {
          const ruleCount = count || 0;
          setRuleDataStatus({ loaded: ruleCount > 0, count: ruleCount, checking: false });
        }
      } catch (error) {
        console.error('Failed to check rule data:', error);
        setRuleDataStatus({ loaded: false, count: 0, checking: false });
      }
    };

    checkRuleData();
  }, []);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  // Handle ESC key to close modal
  useEscapeKey(onClose);

  const handleAskQuestion = async (text = question) => {
    if (!text.trim()) {
      return;
    }

    const userMessage: ChatMessage = {
      id: uuidv4(),
      role: 'user',
      content: text.trim(),
      timestamp: new Date(),
    };

    setChatMessages((prev) => [...prev, userMessage]);
    setQuestion('');
    setLoading(true);

    try {
      // Detect language from question
      const isKorean = /[ㄱ-ㅎ|ㅏ-ㅣ|가-힣]/.test(text);
      const language = isKorean ? 'ko' : 'en';

      // Call Edge Function
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const apiKey = getStoredApiKey();
      if (!supabaseUrl) {
        throw new Error('Supabase URL not configured');
      }

      if (!apiKey) {
        throw new Error('API key not found');
      }

      const data = await withModelFallback(async (model) => {
        const response = await fetch(
          `${supabaseUrl}/functions/v1/tennis-rag-query`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              question: text.trim(),
              gemini_api_key: apiKey,
              model: model,
              match_count: 5,
              match_threshold: 0.3,
            }),
          }
        );

        const body = await response.json();
        if (!response.ok) {
          const errorMsg = body.error || 'Unknown error';
          console.error('[Tennis Rules] Request failed:', { errorMsg, status: response.status });
          throw Object.assign(new Error(`${response.status} ${errorMsg}`), { status: response.status });
        }
        return body;
      });
      if (getStoredModel() !== currentModel) handleModelChange(getStoredModel()); // the chosen model is gone

      const assistantMessage: ChatMessage = {
        id: uuidv4(),
        role: 'assistant',
        content: data.answer || '답변이 비어 있습니다. 다시 물어봐 주세요.',
        timestamp: new Date(),
        sources: data.sources?.slice(0, 3).map((m: { rule_id: string; source_file: string; similarity: number }) => ({
          rule_id: m.rule_id,
          source_file: m.source_file,
          similarity: m.similarity,
        })),
      };

      setChatMessages((prev) => [...prev, assistantMessage]);
    } catch (error: unknown) {
      // Log detailed error for debugging (secure logs only)
      console.error('Chat error:', error);

      const errorText = error instanceof Error ? error.message : 'Unknown error';
      const isGeminiError = errorText.includes('GEMINI_API_ERROR');
      const isQuotaError = API_ERROR_KEYWORDS.QUOTA_EXCEEDED.some(keyword =>
        errorText.includes(keyword)
      );
      const isInvalidKey = API_ERROR_KEYWORDS.INVALID_KEY.some(keyword =>
        errorText.includes(keyword)
      );

      // Determine error type for ErrorActionPanel
      let errorType: 'quota' | 'invalid_key' | 'network' | 'generic';
      let toastMessage: string;

      if (isQuotaError) {
        errorType = 'quota';
        toastMessage = '사용 한도를 넘었습니다. 모델이나 키를 바꿔 주세요.';
      } else if (isInvalidKey) {
        errorType = 'invalid_key';
        toastMessage = 'API 키가 맞지 않습니다. 키를 확인해 주세요.';
      } else if (errorText.includes('fetch') || errorText.includes('network')) {
        errorType = 'network';
        toastMessage = '연결하지 못했습니다. 인터넷 연결을 확인해 주세요.';
      } else {
        errorType = 'generic';
        toastMessage = '답변을 받지 못했습니다. 다시 물어봐 주세요.';
      }

      showToast(toastMessage, 'error');
      setLastError({ type: errorType, message: errorText });
    } finally {
      setLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleAskQuestion();
    }
  };

  // Use hook's handleRetry with component-specific retry logic
  const handleRetry = () => {
    hookHandleRetry(() => {
      if (chatMessages.length > 0) {
        const lastUserMessage = [...chatMessages].reverse().find(m => m.role === 'user');
        if (lastUserMessage) {
          handleAskQuestion(lastUserMessage.content);
        }
      }
    });
  };

  return (
    <div onClick={onClose} className="fixed inset-0 !mt-0 bg-ink/40 flex items-center justify-center z-50 sm:p-4 animate-in fade-in">
      <div onClick={(e) => e.stopPropagation()} className="bg-surface sm:rounded-2xl max-w-2xl w-full h-full sm:h-[85vh] flex flex-col animate-in slide-in-from-bottom-4">
        {/* Header */}
        <div className="p-4 sm:p-6 border-b border-line flex-shrink-0">
          {/* Top Row: Title and Close */}
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <BookOpen size={20} className="text-court" />
              <h2 className="text-xl">
                테니스 규칙 질문
              </h2>
            </div>
            <button
              onClick={onClose}
              aria-label="닫기"
              className="w-11 h-11 -mr-2 flex items-center justify-center text-ink-mute hover:text-ink transition-colors"
            >
              <X size={20} />
            </button>
          </div>

          {/* Bottom Row: Status, Model, and Clear */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            {/* Rule Data Status Indicator */}
            {ruleDataStatus.checking ? (
              <div className="flex items-center gap-1.5 text-xs text-ink-mute">
                <Loader size={12} className="animate-spin" />
                <span>확인 중</span>
              </div>
            ) : ruleDataStatus.loaded ? (
              <div className="flex items-center gap-1.5 text-xs text-ink-mute">
                <CheckCircle2 size={12} />
                <span>규칙 자료 {ruleDataStatus.count}건</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-xs text-warn bg-warn-tint px-2 py-1 rounded-full border border-warn/30">
                <AlertCircle size={12} />
                <span>규칙 자료 없음</span>
              </div>
            )}

            <div className="flex items-center gap-2">
              {/* Model Switcher */}
              <ModelSwitcher
                currentModel={currentModel}
                onModelChange={handleModelChange}
                showInHeader={true}
                models={availableModels}
              />
              {/* API Key Reset */}
              <button
                onClick={() => setShowApiKeyModal(true)}
                className="text-ink-mute hover:text-court text-sm px-3 h-11 rounded-lg border border-line bg-surface hover:bg-sunken transition-colors whitespace-nowrap"
                title="Gemini API 키 변경"
              >
                키 변경
              </button>
              {/* Clear Button */}
              {chatMessages.length > 0 && (
                <button
                  onClick={clearChat}
                  className="text-ink-mute hover:text-ink text-sm px-3 h-11 rounded-lg border border-line bg-surface hover:bg-sunken transition-colors whitespace-nowrap"
                  title="대화 지우기"
                >
                  지우기
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Chat Messages */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="space-y-4">
            {chatMessages.length === 0 ? (
              <div className="py-4">
                <p className="text-ink-soft">궁금한 규칙을 물어보세요. 국제테니스연맹(ITF) 규칙집에서 찾아 답합니다.</p>
                <div className="mt-5 divide-y divide-line border-y border-line">
                  {suggestedQuestions.map((text) => (
                    <button
                      key={text}
                      onClick={() => handleAskQuestion(text)}
                      className="w-full min-h-[52px] py-3 text-left font-medium hover:text-court transition-colors"
                    >
                      {text}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {chatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${
                      msg.role === 'user' ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    <div
                      className={`max-w-[85%] rounded-lg p-4 ${
                        msg.role === 'user'
                          ? 'bg-court text-white'
                          : 'bg-sunken text-ink'
                      }`}
                    >
                      {msg.role === 'user' ? (
                        <p className="text-sm whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                      ) : (
                        <div
                          className="prose prose-sm max-w-none [&>*:last-child]:mb-0"
                          dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(msg.content) }}
                        />
                      )}

                      <p className={`text-xs mt-2 ${msg.role === 'user' ? 'text-white' : 'text-ink-mute'}`}>
                        {msg.timestamp.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  </div>
                ))}

                {/* Error Action Panel */}
                {lastError && !loading && (
                  <div className="flex justify-start">
                    <div className="max-w-[85%]">
                      <ErrorActionPanel
                        errorType={lastError.type}
                        errorMessage={lastError.message}
                        currentModel={currentModel}
                        onModelChange={handleModelChange}
                        onApiKeyUpdated={handleApiKeyUpdated}
                        onRetry={handleRetry}
                        models={availableModels}
                      />
                    </div>
                  </div>
                )}

                {loading && (
                  <div className="flex justify-start">
                    <div className="bg-sunken text-court rounded-lg p-4">
                      <Loader size={20} className="animate-spin" />
                    </div>
                  </div>
                )}

                <div ref={chatEndRef} />
              </>
            )}
          </div>
        </div>

        {/* Input Area */}
        <div className="p-4 border-t border-line flex-shrink-0">
          <div className="flex gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="규칙을 물어보세요"
              aria-label="질문"
              disabled={loading}
              className="flex-1 min-w-0 bg-surface border border-line-strong rounded-xl px-4 py-3 text-base text-ink placeholder:text-ink-mute focus:outline-none focus:border-court disabled:opacity-50"
            />
            <button
              onClick={() => handleAskQuestion()}
              aria-label="질문 보내기"
              disabled={loading || !question.trim()}
              className="bg-court hover:bg-court/90 px-4 py-3 rounded-lg text-white font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Send size={20} />
            </button>
          </div>
        </div>
      </div>

      {/* API Key Change Modal — opens on top of this modal */}
      {showApiKeyModal && (
        <GeminiApiKeySettings
          forceKeyStep={true}
          onModelsLoaded={setAvailableModels}
          onClose={() => {
            setShowApiKeyModal(false);
            handleApiKeyUpdated();
          }}
          onKeyUpdate={(hasKey) => {
            if (!hasKey) setShowApiKeyModal(false);
          }}
        />
      )}
    </div>
  );
};
