import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: "15mb" }));

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

let cachedTtsClient: GoogleGenAI | null = null;

// speechMetadata and speechConfig require v1beta (SDK 3.0+ defaults to v1).
function getTtsClient() {
  if (cachedTtsClient) return cachedTtsClient;
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }
  cachedTtsClient = new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
  return cachedTtsClient;
}

function getErrorStatusAndMessage(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("GEMINI_API_KEY")) {
    return { status: 500, message: "Server API key is missing. Check Settings > Secrets." };
  }
  if (raw.includes("403") || raw.includes("PERMISSION_DENIED")) {
    return { status: 403, message: "API permission denied. Please verify your Gemini API key in Settings > Secrets." };
  }
  if (raw.includes("429") || raw.includes("RESOURCE_EXHAUSTED")) {
    return { status: 429, message: "Rate limit reached. Please wait a moment and try again." };
  }
  return { status: 500, message: raw || "Unexpected error communicating with Gemini." };
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

const ttsServerCache = new Map<string, string>();

app.post("/api/tts", async (req, res) => {
  try {
    const { text, style, voiceName, lang, singing, ttsMode, songTitle } = req.body as {
      text?: string;
      style?: string;
      voiceName?: string;
      lang?: "en" | "zh";
      singing?: boolean;
      ttsMode?: "singAlong" | "phonicsSlow" | "standard";
      songTitle?: string;
    };

    if (!text || !text.trim()) {
      res.status(400).json({ error: "Text is required for speech generation." });
      return;
    }

    const cleanText = text.trim().slice(0, 1200);
    const detectedLang: "en" | "zh" =
      lang === "zh" || (!lang && /[\u4e00-\u9fff]/.test(cleanText) && !/[a-zA-Z]{3,}/.test(cleanText))
        ? "zh"
        : "en";

    const allowedVoices = ["Puck", "Charon", "Kore", "Fenrir", "Zephyr"];
    const isSinging = ttsMode === "singAlong" || Boolean(singing);
    const chosenVoice =
      isSinging && detectedLang === "zh"
        ? "Kore"
        : voiceName && allowedVoices.includes(voiceName)
        ? voiceName
        : detectedLang === "zh"
        ? "Zephyr"
        : "Kore";

    const cleanSongTitle = songTitle ? songTitle.trim().slice(0, 80) : "";
    const zhSongHint = cleanSongTitle ? `《${cleanSongTitle}》` : "";
    const enSongHint = cleanSongTitle ? ` "${cleanSongTitle}"` : "";

    const defaultStyle =
      detectedLang === "zh"
        ? ttsMode === "phonicsSlow"
          ? "请用标准清晰的中国普通话女幼师声音，放慢语速、温柔自然地读出每个汉字和拼音声调，咬字清晰。"
          : isSinging
          ? `你是一位甜美温柔的幼儿园音乐老师，正在用真正的歌声轻声演唱经典中文童谣${zhSongHint}。请务必用歌唱的曲调和拉长的乐句唱出来，有明显的高低音旋律变化和轻快节拍，绝对不要用平淡的说话或朗读腔调！`
          : "请用温柔亲切、标准纯正的中国普通话女幼师声音自然清晰地朗读，声调自然准确，不要有外语口音。"
        : ttsMode === "phonicsSlow"
        ? "Warm, gentle female preschool teacher pronouncing each English word slowly and clearly for young children."
        : isSinging
        ? `Sweet, joyful female kindergarten music teacher warmly singing the children's song${enSongHint} in a clear, steady melodic singing voice, gently holding musical notes and keeping a cheerful sing-along rhythm rather than speaking.`
        : "Warm, cheerful, expressive preschool teacher speaking clearly for young children.";

    const finalStyle =
      detectedLang === "zh"
        ? style && /[\u4e00-\u9fff]/.test(style)
          ? style.trim()
          : defaultStyle
        : style?.trim() || defaultStyle;

    const ttsInputText =
      isSinging && detectedLang === "zh" && !cleanText.includes("♪")
        ? `♪ ${cleanText.replace(/\n+/g, " ♪\n♪ ")} ♪`
        : cleanText;

    const cacheKey = `v4::${detectedLang}::${ttsMode || (singing ? "sing" : "speak")}::${chosenVoice}::${cleanSongTitle}::${finalStyle}::${cleanText}`;
    const cached = ttsServerCache.get(cacheKey);
    if (cached) {
      res.json({ audioBase64: cached, mimeType: "audio/wav" });
      return;
    }

    const client = getTtsClient();

    // Use flagship expressive audio model for Chinese singing so it sings real melodic pitch contours instead of reading spoken tones
    const modelsToTry =
      isSinging && detectedLang === "zh"
        ? ["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts"]
        : ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts"];

    let base64Audio: string | undefined;
    let lastError: unknown = null;

    for (const modelName of modelsToTry) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const response = await client.models.generateContent({
            model: modelName,
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: ttsInputText,
                    speechMetadata: {
                      style: finalStyle,
                    },
                  },
                ],
              },
            ],
            config: {
              responseModalities: ["AUDIO"],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: chosenVoice },
                },
              },
            },
          });

          base64Audio =
            response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
          if (base64Audio) break;
        } catch (err) {
          lastError = err;
          const msg = err instanceof Error ? err.message : String(err);
          const isRateLimit = msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED");
          if (isRateLimit && attempt === 0) {
            await new Promise((r) => setTimeout(r, 1500));
            continue;
          }
          break;
        }
      }
      if (base64Audio) break;
    }

    if (!base64Audio) {
      if (lastError) throw lastError;
      res.status(502).json({ error: "No audio returned by Gemini TTS." });
      return;
    }

    if (ttsServerCache.size > 80) {
      const oldestKey = ttsServerCache.keys().next().value;
      if (oldestKey) ttsServerCache.delete(oldestKey);
    }
    ttsServerCache.set(cacheKey, base64Audio);

    res.json({ audioBase64: base64Audio, mimeType: "audio/wav" });
  } catch (err) {
    const { status, message } = getErrorStatusAndMessage(err);
    res.status(status).json({ error: message });
  }
});

app.post("/api/explore-photo", async (req, res) => {
  try {
    const { imageBase64, mimeType, childAge, childName } = req.body as {
      imageBase64?: string;
      mimeType?: string;
      childAge?: number;
      childName?: string;
    };

    if (!imageBase64 || !mimeType) {
      res.status(400).json({ error: "Please capture or upload a photo first." });
      return;
    }

    const ai = getGeminiClient();
    const age = Number(childAge) || 3;
    const name = childName?.trim() || "Little Explorer";

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: imageBase64,
            },
          },
          {
            text: `You are a warm, gentle bilingual preschool teacher helping ${name} (age ${age}) learn about the real world around them. Identify the main everyday object in this photo. Give the English word, a clear phonics syllable/sound breakdown with hyphens in uppercase (like "AP-PLE", "TH-OUGHT", "BA-NA-NA", "C-UP"), the Simplified Chinese word, Pinyin with tone marks, a short warm explanation suitable for a ${age}-year-old, a delightful fun fact, and a "Teach Mommy & Daddy" prompt so the child can proudly share what they learned with their parents.`,
          },
        ],
      },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            englishWord: { type: Type.STRING },
            phonicsBreakdown: { type: Type.STRING },
            chineseWord: { type: Type.STRING },
            pinyin: { type: Type.STRING },
            kidExplanation: { type: Type.STRING },
            funFact: { type: Type.STRING },
            teachParentPrompt: { type: Type.STRING },
            category: { type: Type.STRING },
          },
          required: [
            "englishWord",
            "phonicsBreakdown",
            "chineseWord",
            "pinyin",
            "kidExplanation",
            "funFact",
            "teachParentPrompt",
            "category",
          ],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? "{}").trim());
    res.json(parsed);
  } catch (err) {
    const { status, message } = getErrorStatusAndMessage(err);
    res.status(status).json({ error: message });
  }
});

app.post("/api/imagine-story", async (req, res) => {
  try {
    const { childIdea, childAge, childName } = req.body as {
      childIdea?: string;
      childAge?: number;
      childName?: string;
    };

    if (!childIdea || !childIdea.trim()) {
      res.status(400).json({ error: "Tell me a little idea or word to turn into a story." });
      return;
    }

    const ai = getGeminiClient();
    const age = Number(childAge) || 3;
    const name = childName?.trim() || "Little Storyteller";

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `A ${age}-year-old child named ${name} is trying to relay this imaginative idea: "${childIdea.trim()}".
Turn this into a cozy 4-scene picture-book story that brings their imagination to life for both the child and their parents.
Keep sentences rhythmic, joyful, and clear for age ${age}. Include Simplified Chinese translations for each scene, 3 bilingual vocabulary words from the story with phonics breakdowns (like "DR-A-GON"), and a warm "What Your Child Is Imagining" note for parents.`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            chineseTitle: { type: Type.STRING },
            parentNote: { type: Type.STRING },
            bilingualKeywords: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  english: { type: Type.STRING },
                  phonics: { type: Type.STRING },
                  chinese: { type: Type.STRING },
                  pinyin: { type: Type.STRING },
                },
                required: ["english", "phonics", "chinese", "pinyin"],
              },
            },
            scenes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  caption: { type: Type.STRING },
                  chineseCaption: { type: Type.STRING },
                  palette: { type: Type.STRING },
                  heroEmoji: { type: Type.STRING },
                  propEmojis: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  settingLabel: { type: Type.STRING },
                },
                required: ["caption", "chineseCaption", "palette", "heroEmoji", "propEmojis", "settingLabel"],
              },
            },
          },
          required: ["title", "chineseTitle", "parentNote", "bilingualKeywords", "scenes"],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? "{}").trim());
    res.json(parsed);
  } catch (err) {
    const { status, message } = getErrorStatusAndMessage(err);
    res.status(status).json({ error: message });
  }
});

app.post("/api/parent-insights", async (req, res) => {
  try {
    const { childName, childAge, ageTierLabel, stats, masteredWords, screenMinutesToday } = req.body as {
      childName?: string;
      childAge?: number;
      ageTierLabel?: string;
      stats?: Record<string, number>;
      masteredWords?: string[];
      screenMinutesToday?: number;
    };

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `You are an early childhood bilingual education specialist advising a mother in Singapore.
Child: ${childName || "Child"}, Age ${childAge || 3} (${ageTierLabel || "Explorer"}).
Screen time used today: ${screenMinutesToday ?? 0} minutes (keep Singapore MOH/HPB screen-time limits in mind: minimal/co-viewed for 1-2 yrs, under 30-60 mins/day for 3-6 yrs).
Performance metrics: ${JSON.stringify(stats || {})}.
Mastered words/numbers sample: ${(masteredWords || []).slice(0, 20).join(", ") || "Just getting started"}.

Provide a concise, encouraging summary, 2 observed strengths, 2 gentle growth areas, and 3 customized skill improvement suggestions (each pairing a short in-app activity with a screen-free home play idea).`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            overallSummary: { type: Type.STRING },
            strengths: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            growthFocus: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            weeklySuggestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  area: { type: Type.STRING },
                  title: { type: Type.STRING },
                  inAppPractice: { type: Type.STRING },
                  screenFreeIdea: { type: Type.STRING },
                },
                required: ["area", "title", "inAppPractice", "screenFreeIdea"],
              },
            },
          },
          required: ["overallSummary", "strengths", "growthFocus", "weeklySuggestions"],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? "{}").trim());
    res.json(parsed);
  } catch (err) {
    const { status, message } = getErrorStatusAndMessage(err);
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Little Sprout Studio server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
