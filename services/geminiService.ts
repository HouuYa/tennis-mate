import type { GenerateContentParameters } from "@google/genai";
import { Player, Match } from "../types";
import type { reviewData } from "../utils/notes";
import { AI_INSTRUCTION, NOTE_INSTRUCTION, API_ERROR_KEYWORDS } from "../constants";

const GEMINI_API_KEY_STORAGE = 'tennis-mate-gemini-api-key';
const GEMINI_MODEL_STORAGE = 'tennis-mate-gemini-model';

// Dynamic model interface (returned by fetchAvailableModels)
export interface DynamicGeminiModel {
  id: string;
  name: string;
  description: string;
  recommended?: boolean;
}

// Google points these names at its newest model, so they do not go out of date with the app
export const DEFAULT_GEMINI_MODEL = 'gemini-flash-lite-latest';

// Used until the real list arrives, or when it cannot be fetched
export const FALLBACK_GEMINI_MODELS: DynamicGeminiModel[] = [
  { id: DEFAULT_GEMINI_MODEL, name: 'Flash-Lite 최신', description: '가장 빠름', recommended: true },
  { id: 'gemini-flash-latest', name: 'Flash 최신', description: '더 자세한 답변' },
];

export type GeminiModelId = string;

// Shut down, but Google still lists them
const RETIRED_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash'];

// By ability, not by name: drawing, speech and robot models take short input or do not reason
const canAnswerQuestions = (model: any, id: string) =>
  id.startsWith('gemini-') && !id.includes('preview') && !RETIRED_MODELS.includes(id)
  && model.supportedGenerationMethods?.includes('generateContent')
  && model.thinking === true && model.inputTokenLimit >= 1_000_000;

// The models this key can use now, asked from Google each time
export const fetchAvailableModels = async (apiKey: string): Promise<DynamicGeminiModel[]> => {
  // Without pageSize Google sends only the first 50, and the newest are at the end
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000&key=${encodeURIComponent(apiKey)}`
  );
  if (!response.ok) throw new Error(`HTTP ${response.status}`);

  const listed: DynamicGeminiModel[] = ((await response.json()).models || [])
    .map((model: any) => ({ model, id: String(model.name).replace('models/', '') }))
    .filter(({ model, id }: { model: any; id: string }) => canAnswerQuestions(model, id))
    .map(({ model, id }: { model: any; id: string }) => ({ id, name: (model.displayName || id).replace(/^Gemini /, ''), description: '' }));

  const always = listed.filter(m => m.id.endsWith('-latest')).map(m => ({
    ...m,
    name: m.name.replace(/ Latest$/, ' 최신'),
    description: '늘 최신 버전',
    recommended: m.id === DEFAULT_GEMINI_MODEL
  }));
  const fixed = listed.filter(m => !m.id.endsWith('-latest')).sort((a, b) => b.id.localeCompare(a.id, 'en', { numeric: true }));
  return [...always.sort((a, b) => Number(b.recommended) - Number(a.recommended)), ...fixed];
};

// Get stored model from localStorage
export const getStoredModel = (): GeminiModelId => {
  const stored = localStorage.getItem(GEMINI_MODEL_STORAGE);
  if (stored && stored.trim().length > 0 && !RETIRED_MODELS.includes(stored)) {
    return stored;
  }
  return DEFAULT_GEMINI_MODEL;
};

// Save model to localStorage
export const saveModel = (model: GeminiModelId): void => {
  localStorage.setItem(GEMINI_MODEL_STORAGE, model);
};

// Google drops models over time. When the chosen one is gone (404), answer with the default one and keep using it
export const withModelFallback = async <T>(run: (model: GeminiModelId) => Promise<T>): Promise<T> => {
  const model = getStoredModel();
  try {
    return await run(model);
  } catch (error) {
    if ((error as { status?: number })?.status !== 404 || model === DEFAULT_GEMINI_MODEL) throw error;
    saveModel(DEFAULT_GEMINI_MODEL);
    return run(DEFAULT_GEMINI_MODEL);
  }
};

const generate = async (apiKey: string, request: Omit<GenerateContentParameters, 'model'>) => {
  const { GoogleGenAI } = await import("@google/genai"); // large, so only when it is used
  const ai = new GoogleGenAI({ apiKey });
  return withModelFallback(model => ai.models.generateContent({ ...request, model }));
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
    const response = await generate(apiKey.trim(), {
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

  return ask(`Here is the tennis club data: ${JSON.stringify(dataSummary)}`, AI_INSTRUCTION, userApiKey);
};

/** 내 노트와 그날 경기를 함께 돌아본 글 */
export const generateNoteReview = (data: ReturnType<typeof reviewData>): Promise<string> =>
  ask(`Here are my notes and matches: ${JSON.stringify(data)}`, NOTE_INSTRUCTION);

const ask = async (contents: string, systemInstruction: string, userApiKey?: string): Promise<string> => {
  // Priority: userApiKey > stored key > env key
  const apiKey = userApiKey || getStoredApiKey() || import.meta.env.VITE_GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error("Gemini API 키가 없습니다. 키를 먼저 등록해 주세요.");
  }

  try {
    const response = await generate(apiKey, {
      contents,
      config: {
        systemInstruction,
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

    if (error instanceof Error && errorContainsKeywords(error.message, API_ERROR_KEYWORDS.OVERLOADED)) {
      throw new Error("지금 Google AI를 쓰는 사람이 많아 답을 받지 못했습니다. 잠시 뒤 다시 눌러 주세요.");
    }

    throw new Error("분석하지 못했습니다. 인터넷 연결과 선택한 AI 모델을 확인해 주세요.");
  }
};
