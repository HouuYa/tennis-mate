import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_GEMINI_MODEL, fetchAvailableModels, getStoredModel, saveModel, withModelFallback } from './geminiService';

beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
});

const model = (id: string, extra = {}) => ({ name: `models/${id}`, displayName: id, supportedGenerationMethods: ['generateContent'], thinking: true, inputTokenLimit: 1_048_576, ...extra });

describe('AI model list', () => {
    it('offers only models that can answer questions, with the self-updating names first', async () => {
        const list = [
            model('gemini-3.5-flash-lite'), model('gemini-10-flash'), model('gemini-flash-latest'), model('gemini-flash-lite-latest'),
            model('gemini-2.5-flash'), model('gemini-9-flash-preview'), model('gemma-4'), model('gemini-3-image', { inputTokenLimit: 65_536 }),
            model('gemini-3-tts', { thinking: undefined }), model('gemini-embedding', { supportedGenerationMethods: ['embedContent'] }),
        ];
        const fetchMock = vi.fn(async (_url: string) => new Response(JSON.stringify({ models: list })));
        vi.stubGlobal('fetch', fetchMock);

        const models = await fetchAvailableModels('key');

        expect(models.map(m => m.id)).toEqual(['gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-10-flash', 'gemini-3.5-flash-lite']);
        expect(models[0].recommended).toBe(true);
        expect(fetchMock.mock.calls[0][0]).toContain('pageSize=1000');
    });

    it('replaces a model that was shut down', () => {
        saveModel('gemini-2.5-flash');
        expect(getStoredModel()).toBe(DEFAULT_GEMINI_MODEL);
    });

    it('answers with the default model when the chosen one is gone, and remembers it', async () => {
        saveModel('gemini-3-gone');
        const run = vi.fn(async (id: string) => {
            if (id === 'gemini-3-gone') throw Object.assign(new Error('not found'), { status: 404 });
            return `answer from ${id}`;
        });
        expect(await withModelFallback(run)).toBe(`answer from ${DEFAULT_GEMINI_MODEL}`);
        expect(getStoredModel()).toBe(DEFAULT_GEMINI_MODEL);
    });

    it('does not retry other errors, or a missing default model', async () => {
        const fail = (status: number) => vi.fn(async () => { throw Object.assign(new Error('x'), { status }); });
        const busy = fail(429), gone = fail(404);
        saveModel('gemini-3.5-flash-lite');
        await expect(withModelFallback(busy)).rejects.toThrow();
        expect(busy).toHaveBeenCalledTimes(1);
        expect(getStoredModel()).toBe('gemini-3.5-flash-lite');
        saveModel(DEFAULT_GEMINI_MODEL);
        await expect(withModelFallback(gone)).rejects.toThrow();
        expect(gone).toHaveBeenCalledTimes(1);
    });
});
