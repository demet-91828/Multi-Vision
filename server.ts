import dotenv from 'dotenv';

const injectedGeminiKey = process.env.GEMINI_API_KEY;
dotenv.config({ override: true });
if (injectedGeminiKey) {
  process.env.GEMINI_API_KEY = injectedGeminiKey;
}
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import type { Request, Response } from 'express';
import type { NeuralNode, NodeContribution, SoulProfile } from './src/types/mindstone.ts';
import {
  getProviderCatalog,
  runSubMindWithResilience,
  streamMultiVisionSynthesis,
} from './server/providers.ts';
import {
  getVoiceStatus,
  synthesizeSpeech,
  transcribeAudio,
} from './server/voice.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '15mb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.get('/api/providers', (_req: Request, res: Response) => {
  res.json({ providers: getProviderCatalog() });
});

app.get('/api/voice/status', async (_req: Request, res: Response) => {
  try {
    const status = await getVoiceStatus();
    res.json(status);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Ses durumu alınamadı.',
    });
  }
});

app.post('/api/voice/transcribe', async (req: Request, res: Response) => {
  try {
    const { audioBase64, mimeType } = req.body as {
      audioBase64?: string;
      mimeType?: string;
    };
    if (!audioBase64 || typeof audioBase64 !== 'string') {
      res.status(400).json({ error: 'Ses verisi eksik.' });
      return;
    }
    const result = await transcribeAudio({
      audioBase64,
      mimeType: typeof mimeType === 'string' ? mimeType : 'audio/webm',
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Ses yazıya dökülemedi.',
    });
  }
});

app.post('/api/voice/speak', async (req: Request, res: Response) => {
  try {
    const { text, voiceId } = req.body as { text?: string; voiceId?: string };
    if (!text || typeof text !== 'string') {
      res.status(400).json({ error: 'Seslendirilecek metin eksik.' });
      return;
    }
    const result = await synthesizeSpeech({ text, voiceId });
    res.json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Ses üretilemedi.',
    });
  }
});

interface SynthesizeBody {
  prompt?: string;
  history?: Array<{ role: 'user' | 'soul'; content: string }>;
  soulProfile?: SoulProfile;
  nodes?: NeuralNode[];
}

app.post('/api/synthesize', async (req: Request, res: Response) => {
  const body = req.body as SynthesizeBody;
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  const history = Array.isArray(body.history) ? body.history : [];
  const soulProfile = body.soulProfile;
  const nodes = Array.isArray(body.nodes)
    ? body.nodes.filter((n) => n.enabled && n.weight > 0)
    : [];

  if (!prompt) {
    res.status(400).json({ error: 'Sentez için bir istem (prompt) gereklidir.' });
    return;
  }
  if (!soulProfile) {
    res.status(400).json({ error: 'Ruh profili belirtilmedi.' });
    return;
  }
  if (nodes.length === 0) {
    res.status(400).json({ error: 'En az bir aktif zihin lobu seçili olmalıdır.' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  let clientClosed = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
    }
  });

  const sendEvent = (event: string, data: unknown) => {
    if (clientClosed) return;
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  const startedAt = Date.now();

  try {
    sendEvent('phase', { phase: 'subminds', total: nodes.length });

    const contributions: NodeContribution[] = await Promise.all(
      nodes.map(async (node) => {
        sendEvent('node_start', {
          nodeId: node.id,
          name: node.name,
          provider: node.provider,
          model: node.model,
        });

        const nodeStart = Date.now();
        const outcome = await runSubMindWithResilience({
          node,
          userPrompt: prompt,
          history,
          allowFailover: soulProfile.allowFailover ?? true,
        });

        const result: NodeContribution = {
          nodeId: node.id,
          name: node.name,
          role: node.role,
          weight: node.weight,
          provider: node.provider,
          actualProvider: outcome.actualProvider,
          model: node.model,
          actualModel: outcome.actualModel,
          latencyMs: Date.now() - nodeStart,
          impulse: outcome.impulse,
          fallbackNote: outcome.fallbackNote,
          error: outcome.error,
        };
        sendEvent('node_complete', result);
        return result;
      })
    );

    if (clientClosed) return;

    const validContributions = contributions.filter(
      (c): c is NodeContribution & { impulse: NonNullable<NodeContribution['impulse']> } =>
        Boolean(c.impulse)
    );

    if (validContributions.length === 0) {
      const firstError =
        contributions.find((c) => c.error)?.error ||
        'Hiçbir alt zihin lobundan geçerli yanıt alınamadı.';
      sendEvent('error', { message: firstError });
      res.end();
      return;
    }

    sendEvent('phase', { phase: 'soul' });

    const synthesisMeta = await streamMultiVisionSynthesis({
      soulProfile,
      userPrompt: prompt,
      history,
      contributions: validContributions.map((c) => ({
        name: c.name,
        role: c.role,
        weight: c.weight,
        actualProvider: c.actualProvider,
        impulse: c.impulse,
      })),
      onChunk: (text) => {
        sendEvent('soul_chunk', { text });
      },
    });

    sendEvent('complete', {
      totalLatencyMs: Date.now() - startedAt,
      activeNodeCount: validContributions.length,
      synthesizerUsed: synthesisMeta.synthesizerUsed,
      fallbackNotice: synthesisMeta.fallbackNotice,
    });
    res.end();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Multi Vision sentez hatası oluştu.';
    sendEvent('error', { message });
    res.end();
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Multi Vision server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
