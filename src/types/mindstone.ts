export type ProviderId = 'gemini' | 'groq' | 'cohere' | 'local';

export interface ProviderInfo {
  id: ProviderId;
  name: string;
  description: string;
  configured: boolean;
  envHint: string[];
  models: Array<{ id: string; label: string }>;
  defaultModel: string;
}

export interface NeuralNode {
  id: string;
  name: string;
  role: string;
  archetype: string;
  directive: string;
  weight: number;
  provider: ProviderId;
  model: string;
  enabled: boolean;
  accentHex: string;
}

export interface SoulProfile {
  id: string;
  name: string;
  subtitle: string;
  directive: string;
  synthesisDepth: 'fast' | 'balanced' | 'deep';
  synthesizerProvider: ProviderId;
  synthesizerModel: string;
  allowFailover: boolean;
}

export interface SubMindImpulse {
  stance: string;
  tension: string;
  tone: string;
  confidence: number;
}

export interface NodeContribution {
  nodeId: string;
  name: string;
  role: string;
  weight: number;
  provider: ProviderId;
  actualProvider: ProviderId;
  model: string;
  actualModel: string;
  latencyMs: number;
  impulse?: SubMindImpulse;
  fallbackNote?: string;
  error?: string;
}

export interface ChatTurn {
  id: string;
  role: 'user' | 'soul';
  content: string;
  timestamp: number;
  soulProfileName?: string;
  synthesizerUsed?: string;
  fallbackNotice?: string;
  contributions?: NodeContribution[];
  totalLatencyMs?: number;
  error?: string;
}

export interface ChatSession {
  id: string;
  title: string;
  createdAt: number;
  turns: ChatTurn[];
}
