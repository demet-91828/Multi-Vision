import { GoogleGenAI } from '@google/genai';

const DEFAULT_ELEVENLABS_VOICE_ID = 'cjVigY5qzO86Huf0OWal'; // Eric - Smooth, Trustworthy (soft male tenor)

let cachedTtsAi: GoogleGenAI | null = null;
function getTtsGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY tanımlı değil.');
  }
  if (!cachedTtsAi) {
    cachedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedTtsAi;
}

function getSttGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY tanımlı değil.');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface VoiceStatus {
  elevenlabsConfigured: boolean;
  elevenlabsReady: boolean;
  elevenlabsMessage: string;
  elevenlabsVoices: Array<{ id: string; name: string }>;
  geminiTtsReady: boolean;
  groqSttReady: boolean;
}

export async function getVoiceStatus(): Promise<VoiceStatus> {
  const elKey = process.env.ELEVENLABS_API_KEY?.trim() || '';
  const geminiReady = Boolean(process.env.GEMINI_API_KEY);
  const groqReady = Boolean(process.env.GROQ_API_KEY);

  if (!elKey) {
    return {
      elevenlabsConfigured: false,
      elevenlabsReady: false,
      elevenlabsMessage: 'ELEVENLABS_API_KEY tanımlı değil; Gemini Ses Motoru aktif.',
      elevenlabsVoices: [],
      geminiTtsReady: geminiReady,
      groqSttReady: groqReady,
    };
  }

  try {
    const res = await fetch('https://api.elevenlabs.io/v1/voices', {
      headers: { 'xi-api-key': elKey },
      signal: AbortSignal.timeout(8000),
    });

    if (res.ok) {
      const data = (await res.json()) as {
        voices?: Array<{
          voice_id: string;
          name: string;
          category?: string;
          labels?: { gender?: string; description?: string };
        }>;
      };
      const preferredOrder = [
        'cjVigY5qzO86Huf0OWal', // Eric - Smooth, Trustworthy
        'nPczCjzI2devNBz1zQrb', // Brian - Deep, Resonant and Comforting
        'bIHbv24MWmeRgasZH58o', // Will - Relaxed Optimist
        'iP95p4xoKVk53GoZ742B', // Chris - Charming, Down-to-Earth
        'pqHfZKP75CvOlQylNhV4', // Bill - Wise, Mature, Balanced
        'JBFqnCBsd6RMkjVDRZzb', // George - Warm Storyteller
      ];

      const usable = (data.voices || []).filter(
        (v) => v.category === 'premade' || v.category === 'cloned'
      );
      usable.sort((a, b) => {
        const ai = preferredOrder.indexOf(a.voice_id);
        const bi = preferredOrder.indexOf(b.voice_id);
        if (ai !== -1 && bi !== -1) return ai - bi;
        if (ai !== -1) return -1;
        if (bi !== -1) return 1;
        const aMale = a.labels?.gender === 'male' ? 0 : 1;
        const bMale = b.labels?.gender === 'male' ? 0 : 1;
        return aMale - bMale;
      });

      const voices = usable.slice(0, 14).map((v) => ({
        id: v.voice_id,
        name: v.name,
      }));

      return {
        elevenlabsConfigured: true,
        elevenlabsReady: true,
        elevenlabsMessage: 'ElevenLabs aktif.',
        elevenlabsVoices: voices,
        geminiTtsReady: geminiReady,
        groqSttReady: groqReady,
      };
    }

    const errText = await res.text();
    const isKeyId = errText.includes('api_key_id_used_as_api_key');
    return {
      elevenlabsConfigured: true,
      elevenlabsReady: false,
      elevenlabsMessage: isKeyId
        ? "Girilen değer ElevenLabs Key ID'si (sk_ ile başlayan gizli anahtar değil). Ses için otomatik Gemini TTS aktif."
        : `ElevenLabs doğrulanamadı (HTTP ${res.status}); Gemini TTS aktif.`,
      elevenlabsVoices: [],
      geminiTtsReady: geminiReady,
      groqSttReady: groqReady,
    };
  } catch {
    return {
      elevenlabsConfigured: true,
      elevenlabsReady: false,
      elevenlabsMessage: 'ElevenLabs bağlantısı zaman aşımına uğradı; Gemini TTS aktif.',
      elevenlabsVoices: [],
      geminiTtsReady: geminiReady,
      groqSttReady: groqReady,
    };
  }
}

export function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' kod bloğu. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^\s*[-*]\s+/gm, '')
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 1800);
}

export async function synthesizeSpeech(params: {
  text: string;
  voiceId?: string;
}): Promise<{
  audioBase64: string;
  mimeType: string;
  engine: 'elevenlabs' | 'gemini-tts';
  fallbackNotice?: string;
}> {
  const cleanText = cleanTextForSpeech(params.text);
  if (!cleanText) {
    throw new Error('Seslendirilecek metin bulunamadı.');
  }

  const elKey = process.env.ELEVENLABS_API_KEY?.trim() || '';
  let elErrorNote: string | undefined;

  if (elKey) {
    try {
      const targetVoice = params.voiceId || DEFAULT_ELEVENLABS_VOICE_ID;
      const res = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(targetVoice)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'audio/mpeg',
            'xi-api-key': elKey,
          },
          body: JSON.stringify({
            text: cleanText,
            model_id: 'eleven_multilingual_v2',
            voice_settings: {
              stability: 0.72,
              similarity_boost: 0.78,
              style: 0.12,
              use_speaker_boost: true,
              speed: 0.96,
            },
          }),
          signal: AbortSignal.timeout(25000),
        }
      );

      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        return {
          audioBase64: buf.toString('base64'),
          mimeType: 'audio/mpeg',
          engine: 'elevenlabs',
        };
      }

      const errBody = await res.text();
      if (errBody.includes('api_key_id_used_as_api_key')) {
        elErrorNote =
          "ElevenLabs anahtarı yerine Key ID girilmiş ('sk_' ile başlayan anahtar gerekli); Gemini Ses Motoru ile seslendirildi.";
      } else {
        elErrorNote = `ElevenLabs yanıt vermedi (HTTP ${res.status}); Gemini Ses Motoru ile seslendirildi.`;
      }
    } catch (err) {
      elErrorNote = `ElevenLabs hatası (${err instanceof Error ? err.message : 'bağlantı'}); Gemini Ses Motoru ile seslendirildi.`;
    }
  }

  // Fallback / Primary Gemini TTS
  const ttsAi = getTtsGeminiClient();
  const response = await ttsAi.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: cleanText,
            speechMetadata: {
              style: 'Calm, wise, natural, articulate Turkish voice',
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Charon' },
        },
      },
    },
  });

  const base64Audio =
    response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('Ses üretimi boş yanıt döndürdü.');
  }

  return {
    audioBase64: base64Audio,
    mimeType: 'audio/wav',
    engine: 'gemini-tts',
    fallbackNotice: elErrorNote,
  };
}

export async function transcribeAudio(params: {
  audioBase64: string;
  mimeType: string;
}): Promise<{ text: string; engine: 'groq-whisper' | 'gemini-transcribe' }> {
  const { audioBase64, mimeType } = params;
  const cleanMime = mimeType.split(';')[0] || 'audio/webm';
  const ext = cleanMime.includes('mp4')
    ? 'mp4'
    : cleanMime.includes('ogg')
      ? 'ogg'
      : cleanMime.includes('wav')
        ? 'wav'
        : 'webm';

  const isSilentArtifact = (text: string) => {
    const normalized = text.trim().toLowerCase().replace(/[.,!?]/g, '');
    return (
      !normalized ||
      normalized === 'altyazı mk' ||
      normalized === 'altyazı m k' ||
      normalized === 'altyazı' ||
      normalized === 'sessiz' ||
      normalized === 'empty'
    );
  };

  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (groqKey) {
    try {
      const bytes = Buffer.from(audioBase64, 'base64');
      const form = new FormData();
      form.append(
        'file',
        new Blob([bytes], { type: cleanMime }),
        `recording.${ext}`
      );
      form.append('model', 'whisper-large-v3-turbo');
      form.append('language', 'tr');
      form.append('response_format', 'json');

      const res = await fetch(
        'https://api.groq.com/openai/v1/audio/transcriptions',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${groqKey}`,
          },
          body: form,
          signal: AbortSignal.timeout(25000),
        }
      );

      if (res.ok) {
        const data = (await res.json()) as { text?: string };
        if (data.text && !isSilentArtifact(data.text)) {
          return { text: data.text.trim(), engine: 'groq-whisper' };
        }
      }
    } catch {
      // Fall through to Gemini audio transcription
    }
  }

  // Fallback STT: Gemini v1beta (gemini-3.5-transcribe -> gemini-3.5-flash-lite)
  const ai = getSttGeminiClient();
  for (const model of ['gemini-3.5-transcribe', 'gemini-3.5-flash-lite']) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: cleanMime,
                data: audioBase64,
              },
            },
            {
              text: 'Transcribe the spoken speech accurately in its original language (likely Turkish). If there is no speech, output ONLY the word EMPTY.',
            },
          ],
        },
      });

      const transcript = (response.text || '').trim();
      if (transcript && !isSilentArtifact(transcript)) {
        return { text: transcript, engine: 'gemini-transcribe' };
      }
    } catch {
      // Try next Gemini STT model
    }
  }

  throw new Error('Ses algılanamadı veya çözümlenemedi. Lütfen mikrofona yaklaşıp tekrar konuşun.');
}
