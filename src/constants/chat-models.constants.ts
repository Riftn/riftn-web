import { translateCopy as _translateCopy } from '@/i18n/copy';
/**
 * Chat AI Model Constants
 * ========================
 * Defines available chat AI models for the assistant.
 */

export interface ChatModelOption {
  id: string;
  name: string;
  description: string;
  emoji: string;
}

// Available chat models
export const CHAT_MODEL_OPTIONS: ChatModelOption[] = [
  {
    id: 'auto',
    get name() { return _translateCopy("copy.0286249762f7", { defaultValue: "Auto" }); },
    get description() { return _translateCopy("copy.4a9fd15a895c", { defaultValue: "Riftn trained model" }); },
    emoji: '✨'
  },
  {
    id: 'gemini-4-hydrogen',
    name: 'Gemini 4 Hydrogen',
    get description() { return _translateCopy("copy.98f96a4d8578", { defaultValue: "Fast & free" }); },
    emoji: '⚡'
  },
  {
    id: 'gemini-4-neon',
    name: 'Gemini 4 Neon',
    get description() { return _translateCopy("copy.5386ea5db81c", { defaultValue: "Balanced" }); },
    emoji: '🌟'
  },
  {
    id: 'gemini-4-carbon',
    name: 'Gemini 4 Carbon',
    get description() { return _translateCopy("copy.6157bb4bd99f", { defaultValue: "Best reasoning $$" }); },
    emoji: '💎'
  },
  {
    id: 'gpt-5-mini',
    name: 'GPT-5 Mini',
    get description() { return _translateCopy("copy.af4707aebdfa", { defaultValue: "OpenAI $" }); },
    emoji: '🧠'
  },
  {
    id: 'grok-4',
    name: 'Grok 4',
    get description() { return _translateCopy("copy.362058144c4a", { defaultValue: "xAI flagship $$$" }); },
    emoji: '🔮'
  }
];

/** Older picks open as today's Gemini: the fast slot is Hydrogen, the reasoning slot is Carbon. */
const CHAT_MODEL_RENAMES: Record<string, string> = {
  'gemini-2.5-flash': 'gemini-4-hydrogen',
  'gemini-3-flash': 'gemini-4-hydrogen',
  'gemini-2.5-pro': 'gemini-4-carbon',
  'gemini-3-pro': 'gemini-4-carbon',
};

// Helper to get model by ID
export function getChatModelById(id: string): ChatModelOption | undefined {
  const next = CHAT_MODEL_RENAMES[id] ?? id;
  return CHAT_MODEL_OPTIONS.find(m => m.id === next);
}

/** A saved pick as today's id ('auto' when it no longer exists). */
export function currentChatModel(id: string | null | undefined): string {
  return (id && getChatModelById(id)?.id) || DEFAULT_CHAT_MODEL;
}

// Default model - AUTO for smart selection
export const DEFAULT_CHAT_MODEL = 'auto';

export type ChatModelKey = typeof CHAT_MODEL_OPTIONS[number]['id'];
