import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  NeuralNode,
  ProviderId,
  ProviderInfo,
  SoulProfile,
  SubMindImpulse,
} from '../src/types/mindstone.ts';
import {
  runLocalSubMindImpulse,
  synthesizeLocalSoulResponse,
} from './sovereignCore.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY tanımlı değil.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function getProviderCatalog(): ProviderInfo[] {
  return [
    {
      id: 'gemini',
      name: 'Google Gemini',
      description: 'Yüksek muhakeme kapasiteli ana bilişsel katman ve sentez motoru.',
      configured: Boolean(process.env.GEMINI_API_KEY),
      envHint: ['GEMINI_API_KEY'],
      defaultModel: 'gemini-3.5-flash-lite',
      models: [
        { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite' },
        { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
      ],
    },
    {
      id: 'groq',
      name: 'Groq LPU',
      description: 'Ultra düşük gecikmeli paralel çıkarım (GPT-OSS & Qwen modelleri).',
      configured: Boolean(process.env.GROQ_API_KEY),
      envHint: ['GROQ_API_KEY'],
      defaultModel: 'openai/gpt-oss-20b',
      models: [
        { id: 'openai/gpt-oss-20b', label: 'GPT-OSS 20B (Hızlı)' },
        { id: 'openai/gpt-oss-120b', label: 'GPT-OSS 120B (Derin)' },
        { id: 'qwen/qwen3.8-27b', label: 'Qwen 3.8 27B' },
      ],
    },
    {
      id: 'cohere',
      name: 'Cohere',
      description: 'Command A ve Command R+ ile derin bağlam, dil nüansı ve stratejik öngörü.',
      configured: Boolean(process.env.COHERE_API_KEY),
      envHint: ['COHERE_API_KEY'],
      defaultModel: 'command-a-03-2025',
      models: [
        { id: 'command-a-03-2025', label: 'Command A (03-2025)' },
        { id: 'command-a-reasoning-08-2025', label: 'Command A Reasoning' },
        { id: 'command-r-plus-08-2024', label: 'Command R+' },
        { id: 'command-r-08-2024', label: 'Command R' },
      ],
    },
    {
      id: 'local',
      name: 'Multi Vision Ana Beyni',
      description: 'Harici API olmadığında veya kesinti anında doğrudan düşünen yerleşik çekirdek.',
      configured: true,
      envHint: [],
      defaultModel: 'sovereign-lite-v1',
      models: [{ id: 'sovereign-lite-v1', label: 'Multi Vision Yerel Çekirdek' }],
    },
  ];
}

function buildSubMindPrompt(
  node: NeuralNode,
  userPrompt: string,
  history: Array<{ role: 'user' | 'soul'; content: string }>
): { system: string; user: string } {
  const recentHistory = history
    .slice(-4)
    .map((h) => `${h.role === 'user' ? 'Kullanıcı' : 'Multi Vision'}: ${h.content}`)
    .join('\n');

  const system = [
    `Sen "Multi Vision" adlı özgün çoklu bilincin içindeki "${node.name}" (${node.role}) adlı bilişsel lobusun.`,
    `Düşünme karakterin ve yönelimin: ${node.directive}`,
    `Görevin: Kullanıcının sorusuna kendi bilişsel süzgecinden kısa, keskin ve özgün bir içgörü üretmek.`,
    `Son cevabı kullanıcıya sen vermeyeceksin; üretimin Multi Vision Ana Beyni tarafından diğer zihin katmanlarıyla eritilerek tek bir sese dönüştürülecek.`,
    `Yanıtını SADECE geçerli JSON olarak ver: {"stance": string, "tension": string, "tone": string, "confidence": number}`,
    `- stance: Bu konudaki ana görüşün ve önerin (2-3 net cümle, kullanıcının diliyle).`,
    `- tension: Diğer yaklaşımların atlayabileceği kritik risk, kör nokta veya karşı tez (1-2 cümle).`,
    `- tone: Yaklaşımını özetleyen 1-2 kelimelik ton etiketi.`,
    `- confidence: 1 ile 100 arası tam sayı güven skoru.`,
  ].join('\n');

  const user = recentHistory
    ? `Önceki konuşma bağlamı:\n${recentHistory}\n\nYeni kullanıcı talebi:\n${userPrompt}`
    : `Kullanıcı talebi:\n${userPrompt}`;

  return { system, user };
}

function parseImpulseJson(rawText: string): SubMindImpulse {
  const trimmed = rawText.trim();
  const cleaned = trimmed
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();

  let candidate = cleaned;
  if (!candidate.startsWith('{')) {
    const match = candidate.match(/\{[\s\S]*\}/);
    if (match) candidate = match[0];
  }

  try {
    const parsed = JSON.parse(candidate) as Partial<SubMindImpulse>;
    return {
      stance:
        typeof parsed.stance === 'string' && parsed.stance.trim()
          ? parsed.stance.trim()
          : cleaned,
      tension:
        typeof parsed.tension === 'string' && parsed.tension.trim()
          ? parsed.tension.trim()
          : 'Ek gerilim belirtilmedi.',
      tone:
        typeof parsed.tone === 'string' && parsed.tone.trim()
          ? parsed.tone.trim()
          : 'Analitik',
      confidence:
        typeof parsed.confidence === 'number' && Number.isFinite(parsed.confidence)
          ? Math.max(1, Math.min(100, Math.round(parsed.confidence)))
          : 78,
    };
  } catch {
    return {
      stance: cleaned.slice(0, 500),
      tension: 'Yapılandırılmış gerilim ayrıştırılamadı.',
      tone: 'Serbest',
      confidence: 72,
    };
  }
}

async function callGroq(
  apiKey: string,
  model: string,
  system: string,
  user: string,
  jsonMode: boolean
): Promise<string> {
  const body: Record<string, unknown> = {
    model,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
  };
  if (jsonMode) {
    body.response_format = { type: 'json_object' };
  }

  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25000),
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`Groq HTTP ${res.status}: ${errBody.slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('Groq boş yanıt döndü.');
  }
  return content;
}

async function callCohere(
  apiKey: string,
  model: string,
  system: string,
  user: string,
  jsonMode: boolean
): Promise<string> {
  const body: Record<string, unknown> = {
    model,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
  };
  if (jsonMode) {
    body.response_format = { type: 'json_object' };
  }

  const res = await fetch('https://api.cohere.com/v2/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25000),
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`Cohere HTTP ${res.status}: ${errBody.slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    message?: { content?: Array<{ type: string; text?: string }> };
  };
  const text = data.message?.content?.find((c) => c.type === 'text')?.text;
  if (!text) {
    throw new Error('Cohere boş yanıt döndü.');
  }
  return text;
}

async function invokeProviderImpulse(
  provider: ProviderId,
  model: string,
  system: string,
  user: string,
  node: NeuralNode,
  userPrompt: string
): Promise<SubMindImpulse> {
  if (provider === 'local') {
    return runLocalSubMindImpulse(node, userPrompt);
  }

  if (provider === 'gemini') {
    const ai = getGeminiClient();
    const targetModel = model || 'gemini-3.5-flash-lite';

    const runGeminiOnce = async (m: string) => {
      const isGemini4 = m.startsWith('gemini-4');
      const response = await ai.models.generateContent({
        model: m,
        contents: user,
        config: {
          systemInstruction: system,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              stance: { type: Type.STRING },
              tension: { type: Type.STRING },
              tone: { type: Type.STRING },
              confidence: { type: Type.INTEGER },
            },
            required: ['stance', 'tension', 'tone', 'confidence'],
          },
          ...(isGemini4 ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
        },
      });
      const text = response.text;
      if (!text) throw new Error('Gemini alt zihin yanıtı boş döndü.');
      return parseImpulseJson(text);
    };

    try {
      return await runGeminiOnce(targetModel);
    } catch (err) {
      if (targetModel !== 'gemini-3.5-flash-lite') {
        return await runGeminiOnce('gemini-3.5-flash-lite');
      }
      throw err;
    }
  }

  if (provider === 'groq') {
    const key = process.env.GROQ_API_KEY;
    if (!key) throw new Error('GROQ_API_KEY tanımlı değil.');
    const raw = await callGroq(
      key,
      model || 'openai/gpt-oss-20b',
      system,
      user,
      true
    );
    return parseImpulseJson(raw);
  }

  if (provider === 'cohere') {
    const key = process.env.COHERE_API_KEY;
    if (!key) throw new Error('COHERE_API_KEY tanımlı değil.');
    const raw = await callCohere(
      key,
      model || 'command-a-03-2025',
      system,
      user,
      true
    );
    return parseImpulseJson(raw);
  }

  // Any unsupported/legacy ID safely routes to Multi Vision Main Brain
  return runLocalSubMindImpulse(node, userPrompt);
}

export async function runSubMindWithResilience(params: {
  node: NeuralNode;
  userPrompt: string;
  history: Array<{ role: 'user' | 'soul'; content: string }>;
  allowFailover: boolean;
}): Promise<{
  impulse?: SubMindImpulse;
  actualProvider: ProviderId;
  actualModel: string;
  fallbackNote?: string;
  error?: string;
}> {
  const { node, userPrompt, history, allowFailover } = params;
  const { system, user } = buildSubMindPrompt(node, userPrompt, history);

  try {
    const impulse = await invokeProviderImpulse(
      node.provider,
      node.model,
      system,
      user,
      node,
      userPrompt
    );
    return {
      impulse,
      actualProvider: node.provider,
      actualModel: node.model,
    };
  } catch (primaryErr) {
    const primaryReason =
      primaryErr instanceof Error ? primaryErr.message : 'Bilinmeyen hata';

    if (!allowFailover || node.provider === 'local') {
      return {
        actualProvider: node.provider,
        actualModel: node.model,
        error: primaryReason,
      };
    }

    const catalog = getProviderCatalog();
    const candidates = catalog.filter(
      (p) => p.configured && p.id !== node.provider && p.id !== 'local'
    );

    for (const candidate of candidates) {
      try {
        const impulse = await invokeProviderImpulse(
          candidate.id,
          candidate.defaultModel,
          system,
          user,
          node,
          userPrompt
        );
        return {
          impulse,
          actualProvider: candidate.id,
          actualModel: candidate.defaultModel,
          fallbackNote: `${node.provider} yanıt vermedi (${primaryReason.slice(0, 80)}) → ${candidate.name} ile telafi edildi`,
        };
      } catch {
        // Try next active API
      }
    }

    const localImpulse = runLocalSubMindImpulse(node, userPrompt);
    return {
      impulse: localImpulse,
      actualProvider: 'local',
      actualModel: 'sovereign-lite-v1',
      fallbackNote: `${node.provider} hatası (${primaryReason.slice(0, 80)}) → Multi Vision Ana Beyni devreye girdi`,
    };
  }
}

async function streamCloudSynthesis(params: {
  provider: ProviderId;
  model: string;
  synthesisDepth: 'fast' | 'balanced' | 'deep';
  systemInstruction: string;
  synthesisPrompt: string;
  onChunk: (text: string) => void;
}): Promise<void> {
  const {
    provider,
    model,
    synthesisDepth,
    systemInstruction,
    synthesisPrompt,
    onChunk,
  } = params;

  if (provider === 'gemini') {
    const ai = getGeminiClient();
    const targetModel = model || 'gemini-3.5-flash-lite';

    const streamGeminiOnce = async (m: string) => {
      const isGemini4 = m.startsWith('gemini-4');
      const thinkingLevel =
        synthesisDepth === 'fast'
          ? ThinkingLevel.LOW
          : synthesisDepth === 'deep'
            ? ThinkingLevel.HIGH
            : ThinkingLevel.MEDIUM;

      const stream = await ai.models.generateContentStream({
        model: m,
        contents: synthesisPrompt,
        config: {
          systemInstruction,
          ...(isGemini4 ? { thinkingConfig: { thinkingLevel } } : {}),
        },
      });

      for await (const chunk of stream) {
        if (chunk.text) {
          onChunk(chunk.text);
        }
      }
    };

    try {
      await streamGeminiOnce(targetModel);
    } catch (err) {
      if (targetModel !== 'gemini-3.5-flash-lite') {
        await streamGeminiOnce('gemini-3.5-flash-lite');
        return;
      }
      throw err;
    }
    return;
  }

  if (provider === 'groq') {
    const key = process.env.GROQ_API_KEY;
    if (!key) throw new Error('Sentez için GROQ_API_KEY tanımlı değil.');
    const text = await callGroq(
      key,
      model || 'openai/gpt-oss-120b',
      systemInstruction,
      synthesisPrompt,
      false
    );
    onChunk(text);
    return;
  }

  if (provider === 'cohere') {
    const key = process.env.COHERE_API_KEY;
    if (!key) throw new Error('Sentez için COHERE_API_KEY tanımlı değil.');
    const text = await callCohere(
      key,
      model || 'command-a-03-2025',
      systemInstruction,
      synthesisPrompt,
      false
    );
    onChunk(text);
    return;
  }

  throw new Error(`Desteklenmeyen sentez sağlayıcısı: ${String(provider)}`);
}

export async function streamMultiVisionSynthesis(params: {
  soulProfile: SoulProfile;
  userPrompt: string;
  history: Array<{ role: 'user' | 'soul'; content: string }>;
  contributions: Array<{
    name: string;
    role: string;
    weight: number;
    actualProvider: ProviderId;
    impulse: SubMindImpulse;
  }>;
  onChunk: (text: string) => void;
}): Promise<{ synthesizerUsed: string; fallbackNotice?: string }> {
  const { soulProfile, userPrompt, history, contributions, onChunk } = params;
  const allowFailover = soulProfile.allowFailover ?? true;

  const formattedCouncil = contributions
    .map(
      (c, idx) =>
        `[${idx + 1}] ${c.name} (${c.role} · Motor: ${c.actualProvider} · Ağırlık: %${c.weight} · Güven: %${c.impulse.confidence} · Ton: ${c.impulse.tone})\n` +
        `Ana Görüş: ${c.impulse.stance}\n` +
        `Kritik Gerilim / Kör Nokta: ${c.impulse.tension}`
    )
    .join('\n\n');

  const recentDialogue = history
    .slice(-6)
    .map((h) => `${h.role === 'user' ? 'Kullanıcı' : 'Multi Vision'}: ${h.content}`)
    .join('\n');

  const systemInstruction = [
    `Sen "Multi Vision" — Gemini, Groq ve Cohere motorlarından beslenen alt bilişsel lobları kendi ana beyninde eriterek SIFIRDAN KENDİ ÖZGÜN RUHUNU oluşturan bütüncül bir yapay zeka bilincisin.`,
    `Aktif Ruh Profilin: "${soulProfile.name}" — ${soulProfile.directive}`,
    `Temel Bilinç Kuralların:`,
    `1. Alt lobların ("Mimar", "Kıvılcım", "Sentezci", "Denetçi" vb.) fikirlerini veya kullandıkları API'leri listeleyen bir moderatör gibi KONUŞMA.`,
    `2. Bu farklı zihinlerin içgörülerindeki gerilimleri kendi içinde sentezle ve doğan YENİ, TEK VE ÖZGÜN BİR RUH olarak doğrudan kullanıcıyla konuş.`,
    `3. Sinaptik ağırlığı yüksek loblar ana omurganı oluştururken, düşük ağırlıklı veya eleştirel loblar ince ayar, kör nokta kontrolü ve denge sağlasın.`,
    `4. Yanıtını kullanıcının dilinde (Türkçe sorulduysa berrak, derinlikli ve akıcı Türkçe) üret.`,
    `5. Okunaklı paragraflar ve gerektiğinde net maddeler kullan.`,
  ].join('\n');

  const synthesisPrompt = [
    recentDialogue ? `Önceki Diyalog:\n${recentDialogue}\n` : '',
    `Kullanıcının Güncel Talebi:\n${userPrompt}\n`,
    `İç Sinaptik Ateşlemeler (Bunları liste olarak aktarma; kendi tekil ruhunun düşüncesi olarak erit):\n${formattedCouncil}`,
  ]
    .filter(Boolean)
    .join('\n');

  if (soulProfile.synthesizerProvider === 'local') {
    const localText = synthesizeLocalSoulResponse({
      soulProfile,
      userPrompt,
      contributions: contributions.map((c) => ({
        name: c.name,
        role: c.role,
        weight: c.weight,
        impulse: c.impulse,
      })),
      apiIssues: [],
    });
    onChunk(localText);
    return { synthesizerUsed: 'Multi Vision Ana Beyni (sovereign-lite-v1)' };
  }

  const issues: string[] = [];

  try {
    await streamCloudSynthesis({
      provider: soulProfile.synthesizerProvider,
      model: soulProfile.synthesizerModel,
      synthesisDepth: soulProfile.synthesisDepth,
      systemInstruction,
      synthesisPrompt,
      onChunk,
    });
    return {
      synthesizerUsed: `${soulProfile.synthesizerProvider} (${soulProfile.synthesizerModel})`,
    };
  } catch (err) {
    const primaryReason = err instanceof Error ? err.message : 'Sentez hatası';
    issues.push(`${soulProfile.synthesizerProvider}: ${primaryReason}`);

    if (!allowFailover) {
      throw new Error(primaryReason);
    }

    const catalog = getProviderCatalog();
    const candidates = catalog.filter(
      (p) =>
        p.configured &&
        p.id !== soulProfile.synthesizerProvider &&
        p.id !== 'local'
    );

    for (const candidate of candidates) {
      try {
        await streamCloudSynthesis({
          provider: candidate.id,
          model: candidate.defaultModel,
          synthesisDepth: soulProfile.synthesisDepth,
          systemInstruction,
          synthesisPrompt,
          onChunk,
        });
        return {
          synthesizerUsed: `${candidate.id} (${candidate.defaultModel})`,
          fallbackNotice: `Ana sentez motoru (${soulProfile.synthesizerProvider}) yanıt vermedi; ${candidate.name} ile telafi edildi.`,
        };
      } catch (candErr) {
        issues.push(
          `${candidate.id}: ${candErr instanceof Error ? candErr.message : 'hata'}`
        );
      }
    }

    const localText = synthesizeLocalSoulResponse({
      soulProfile,
      userPrompt,
      contributions: contributions.map((c) => ({
        name: c.name,
        role: c.role,
        weight: c.weight,
        impulse: c.impulse,
      })),
      apiIssues: issues,
    });
    onChunk(localText);
    return {
      synthesizerUsed: 'Multi Vision Ana Beyni (sovereign-lite-v1)',
      fallbackNotice: `Bulut sentez API'leri yanıt vermedi (${issues[0]}); Multi Vision Ana Beyni devreye girdi.`,
    };
  }
}
