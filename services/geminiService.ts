import { GoogleGenAI } from "@google/genai";
import { Player, Match } from "../types";
import { AI_INSTRUCTION, API_ERROR_KEYWORDS } from "../constants";

const GEMINI_API_KEY_STORAGE = 'tennis-mate-gemini-api-key';
const GEMINI_MODEL_STORAGE = 'tennis-mate-gemini-model';

// Dynamic model interface (returned by fetchAvailableModels)
export interface DynamicGeminiModel {
  id: string;
  name: string;
  description: string;
  recommended?: boolean;
  deprecated?: boolean;
  deprecationDate?: string; // ISO date string for near-EOL display
}

// Supplementary known deprecation dates (fallback if API doesn't provide them)
const KNOWN_DEPRECATION_DATES: Record<string, string> = {
  'gemini-2.0-flash': '2026-03-01',
  'gemini-1.5-pro': '2026-03-01',
  'gemini-1.5-flash': '2026-03-01',
  'gemini-1.5-pro-002': '2026-03-01',
  'gemini-1.5-flash-002': '2026-03-01',
};

// Static fallback list (used when API key is not yet available or fetch fails)
export const FALLBACK_GEMINI_MODELS: DynamicGeminiModel[] = [
  { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash', description: '빠르고 정확함', recommended: true },
  { id: 'gemini-2.5-flash-lite', name: 'Gemini 2.5 Flash-Lite', description: '가장 가볍고 빠름' },
  { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro', description: '느리지만 깊이 있는 답변' },
  { id: 'gemini-2.0-flash', name: 'Gemini 2.0 Flash', description: '지원 종료', deprecated: true, deprecationDate: '2026-03-01' },
];

// Backward-compatible alias
export const GEMINI_MODELS = FALLBACK_GEMINI_MODELS;

export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

// Known IDs provide autocompletion; `string & {}` allows any dynamic ID from the API
export type GeminiModelId = typeof FALLBACK_GEMINI_MODELS[number]['id'] | (string & {});

// Fetch available models dynamically from the Gemini REST API.
// Filters out preview, gemma, and non-generateContent models.
export const fetchAvailableModels = async (apiKey: string): Promise<DynamicGeminiModel[]> => {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
  );

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const data = await response.json();
  const now = new Date();
  const ninetyDaysFromNow = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);
  const models: DynamicGeminiModel[] = [];

  for (const model of data.models || []) {
    const id: string = model.name?.replace('models/', '') ?? '';
    if (!id) continue;

    // Only include models that support content generation
    if (!model.supportedGenerationMethods?.includes('generateContent')) continue;

    // Skip preview models (unstable / subject to change without notice)
    if (id.includes('preview')) continue;

    // Skip gemma models (open-weights, different use case)
    if (id.includes('gemma')) continue;

    // Only include the gemini family
    if (!id.startsWith('gemini')) continue;

    // Determine deprecation date: from API response field or known-dates map
    const rawDeprecationDate: string | undefined =
      model.deprecationDate ?? KNOWN_DEPRECATION_DATES[id];

    const deprecated = !!rawDeprecationDate && new Date(rawDeprecationDate) <= now;

    models.push({
      id,
      name: model.displayName || id,
      description: model.description || '',
      recommended: id === DEFAULT_GEMINI_MODEL,
      deprecated,
      deprecationDate: rawDeprecationDate,
    });
  }

  // Sort: recommended first → active → near-EOL → deprecated last
  return models.sort((a, b) => {
    if (a.recommended && !b.recommended) return -1;
    if (!a.recommended && b.recommended) return 1;
    if (a.deprecated && !b.deprecated) return 1;
    if (!a.deprecated && b.deprecated) return -1;
    const aEOL = a.deprecationDate && new Date(a.deprecationDate) <= ninetyDaysFromNow;
    const bEOL = b.deprecationDate && new Date(b.deprecationDate) <= ninetyDaysFromNow;
    if (aEOL && !bEOL) return 1;
    if (!aEOL && bEOL) return -1;
    return a.id.localeCompare(b.id);
  });
};

// Get stored model from localStorage
export const getStoredModel = (): GeminiModelId => {
  const stored = localStorage.getItem(GEMINI_MODEL_STORAGE);
  if (stored && stored.trim().length > 0) {
    return stored;
  }
  return DEFAULT_GEMINI_MODEL;
};

// Save model to localStorage
export const saveModel = (model: GeminiModelId): void => {
  localStorage.setItem(GEMINI_MODEL_STORAGE, model);
};

// Helper function to check if error message contains any of the keywords
const errorContainsKeywords = (message: string, keywords: readonly string[]): boolean => {
  return keywords.some(keyword => message.includes(keyword));
};

// Get stored API key from localStorage
export const getStoredApiKey = (): string | null => {
  return localStorage.getItem(GEMINI_API_KEY_STORAGE);
};

// Save API key to localStorage
export const saveApiKey = (apiKey: string): void => {
  localStorage.setItem(GEMINI_API_KEY_STORAGE, apiKey);
};

// Remove stored API key
export const clearApiKey = (): void => {
  localStorage.removeItem(GEMINI_API_KEY_STORAGE);
};

// Test if API key is valid
export const testApiKey = async (apiKey: string): Promise<{ valid: boolean; error?: string }> => {
  if (!apiKey || apiKey.trim().length === 0) {
    return { valid: false, error: "API 키를 입력하세요." };
  }

  try {
    const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
    const model = getStoredModel();
    const response = await ai.models.generateContent({
      model,
      contents: 'Hello',
      config: { temperature: 0.1 }
    });

    if (response.text) {
      return { valid: true };
    } else {
      return { valid: false, error: "응답이 비어 있습니다. 다시 시도해 주세요." };
    }
  } catch (error: unknown) {
    console.error('API key test error:', error);

    // Handle quota exceeded error (429)
    if (error instanceof Error && errorContainsKeywords(error.message, API_ERROR_KEYWORDS.QUOTA_EXCEEDED)) {
      return {
        valid: false,
        error: "이 키의 사용 한도를 넘었습니다. 다른 키를 넣어 주세요."
      };
    }

    // Handle invalid API key error
    if (error instanceof Error && errorContainsKeywords(error.message, API_ERROR_KEYWORDS.INVALID_KEY)) {
      return {
        valid: false,
        error: "키가 맞지 않습니다. 복사한 키를 다시 확인해 주세요."
      };
    }

    // Provide detailed error message
    return {
      valid: false,
      error: "키를 확인하지 못했습니다. 키와 인터넷 연결을 확인하고 다시 시도해 주세요."
    };
  }
};

export const generateAIAnalysis = async (
  players: Player[],
  matches: Match[],
  userApiKey?: string
): Promise<string> => {
  // Priority: userApiKey > stored key > env key
  const apiKey = userApiKey || getStoredApiKey() || import.meta.env.VITE_GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error("Gemini API 키가 없습니다. 키를 먼저 등록해 주세요.");
  }

  const ai = new GoogleGenAI({ apiKey });

  // Prepare data summary for the model
  const finished = matches.filter(m => m.isFinished);
  const nameOf = (id: string) => players.find(p => p.id === id)?.name ?? '알 수 없음';
  const dataSummary = {
    totalMatches: finished.length,
    players: players.map(p => ({
      name: p.name,
      matches: p.stats.matchesPlayed,
      winRate: p.stats.matchesPlayed > 0 ? (p.stats.wins / p.stats.matchesPlayed).toFixed(2) : 0,
      gameDiff: p.stats.gamesWon - p.stats.gamesLost
    })).sort((a,b) => parseFloat(b.winRate as string) - parseFloat(a.winRate as string)),
    // 짝을 분석할 수 있도록 누가 함께 뛰었는지 보낸다 (최근 50경기)
    recentMatches: [...finished].sort((a, b) => b.timestamp - a.timestamp).slice(0, 50).map(m => ({
      teamA: [nameOf(m.teamA.player1Id), nameOf(m.teamA.player2Id)],
      teamB: [nameOf(m.teamB.player1Id), nameOf(m.teamB.player2Id)],
      score: `${m.scoreA}:${m.scoreB}`
    }))
  };

  try {
    const model = getStoredModel();
    const response = await ai.models.generateContent({
      model,
      contents: `Here is the tennis club data: ${JSON.stringify(dataSummary)}`,
      config: {
        systemInstruction: AI_INSTRUCTION,
        temperature: 0.7,
      }
    });

    return response.text || "분석 결과가 비어 있습니다. 다시 시도해 주세요.";
  } catch (error: unknown) {
    console.error("Gemini API Error:", error instanceof Error ? error.message : error);

    // Handle quota exceeded error (429)
    if (error instanceof Error && errorContainsKeywords(error.message, API_ERROR_KEYWORDS.QUOTA_EXCEEDED)) {
      throw new Error("이 키의 사용 한도를 넘었습니다. 잠시 뒤 다시 시도하거나 다른 키를 넣어 주세요.");
    }

    // Handle invalid API key error
    if (error instanceof Error && errorContainsKeywords(error.message, API_ERROR_KEYWORDS.INVALID_KEY)) {
      throw new Error("API 키가 맞지 않습니다. 키를 다시 확인해 주세요.");
    }

    throw new Error("분석하지 못했습니다. 인터넷 연결과 선택한 AI 모델을 확인해 주세요.");
  }
};
