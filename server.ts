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
  if (raw.includes("GEMINI_API_KEY") || raw.includes("not configured")) {
    return { status: 401, message: "Gemini API key is not configured. Please add your key in Settings > Secrets." };
  }
  if (raw.includes("401") || raw.includes("UNAUTHENTICATED") || raw.includes("API key not valid") || raw.includes("ACCESS_TOKEN_TYPE_UNSUPPORTED")) {
    return { status: 401, message: "Gemini API key is invalid or unauthenticated. Please verify your Gemini API key in Settings > Secrets." };
  }
  if (raw.includes("403") || raw.includes("PERMISSION_DENIED")) {
    return { status: 403, message: "API permission denied. Please verify your Gemini API key in Settings > Secrets." };
  }
  if (raw.includes("prepayment credits") || raw.includes('"code":402') || raw.includes("billing#prepay")) {
    return { status: 402, message: "This Gemini API key belongs to a project whose billing credits have run out. Please use a key from a free-tier project, or add credits to the project." };
  }
  if (raw.includes('"code":503') || raw.includes("UNAVAILABLE") || raw.includes("high demand")) {
    return { status: 503, message: "Gemini is very busy right now." };
  }
  if (raw.includes('"code":404') || raw.includes("is not found for API version") || raw.includes("not supported for generateContent")) {
    return { status: 404, message: "The AI model name is not available for this API key." };
  }
  if (raw.includes("location is not supported") || raw.includes("FAILED_PRECONDITION")) {
    return { status: 403, message: "Gemini is not available from this server's region. Please host the app in a supported region such as the US." };
  }
  if (raw.includes("429") || raw.includes("RESOURCE_EXHAUSTED")) {
    return { status: 429, message: "Rate limit reached. Please wait a moment and try again." };
  }
  return { status: 500, message: "Unable to reach Gemini API. Please check your network and API key in Settings > Secrets." };
}

function buildFallbackStory(childIdea: string, childAge: number, childName: string) {
  const idea = childIdea.trim();
  const lower = idea.toLowerCase();
  const name = childName || "Little Explorer";

  let heroEmoji = "🌟";
  let propEmojis = ["🌿", "✨"];
  let palette = "sunny";
  let title = "A Magical Little Adventure";
  let chineseTitle = "奇妙的小冒险";
  let enWord1 = "FRIEND";
  let zhWord1 = "朋友";
  let pyWord1 = "péng you";
  let phWord1 = "FR-IEND";

  let enWord2 = "HAPPY";
  let zhWord2 = "快乐";
  let pyWord2 = "kuài lè";
  let phWord2 = "HAP-PY";

  let enWord3 = "DREAM";
  let zhWord3 = "美梦";
  let pyWord3 = "měi mèng";
  let phWord3 = "DR-EAM";

  if (lower.includes("turtle") || lower.includes("boat") || lower.includes("leaf")) {
    heroEmoji = "🐢";
    propEmojis = ["🍃", "⛵"];
    palette = "ocean";
    title = "The Sleepy Turtle's River Cruise";
    chineseTitle = "小乌龟的绿叶小船";
    enWord1 = "TURTLE";
    zhWord1 = "乌龟";
    pyWord1 = "wū guī";
    phWord1 = "TUR-TLE";
    enWord2 = "LEAF";
    zhWord2 = "树叶";
    pyWord2 = "shù yè";
    phWord2 = "L-EAF";
    enWord3 = "BOAT";
    zhWord3 = "小船";
    pyWord3 = "xiǎo chuán";
    phWord3 = "B-OAT";
  } else if (lower.includes("bear") || lower.includes("cupcake") || lower.includes("cake")) {
    heroEmoji = "🐻";
    propEmojis = ["🧁", "🍓"];
    palette = "kitchen";
    title = "The Friendly Bear's Sweet Kitchen";
    chineseTitle = "小熊的甜点厨房";
    enWord1 = "BEAR";
    zhWord1 = "小熊";
    pyWord1 = "xiǎo xióng";
    phWord1 = "B-EAR";
    enWord2 = "CAKE";
    zhWord2 = "蛋糕";
    pyWord2 = "dàn gāo";
    phWord2 = "C-AKE";
    enWord3 = "SWEET";
    zhWord3 = "甜蜜";
    pyWord3 = "tián mì";
    phWord3 = "SW-EET";
  } else if (lower.includes("butterfly") || lower.includes("flower") || lower.includes("garden")) {
    heroEmoji = "🦋";
    propEmojis = ["🌸", "🌻"];
    palette = "meadow";
    title = "Butterflies in the Sunlit Meadow";
    chineseTitle = "阳光花园里的小蝴蝶";
    enWord1 = "BUTTERFLY";
    zhWord1 = "蝴蝶";
    pyWord1 = "hú dié";
    phWord1 = "BUT-TER-FLY";
    enWord2 = "FLOWER";
    zhWord2 = "花朵";
    pyWord2 = "huā duǒ";
    phWord2 = "FL-OW-ER";
    enWord3 = "GARDEN";
    zhWord3 = "花园";
    pyWord3 = "huā yuán";
    phWord3 = "GAR-DEN";
  } else if (lower.includes("duck") || lower.includes("cloud") || lower.includes("rainbow")) {
    heroEmoji = "🦆";
    propEmojis = ["🌈", "☁️"];
    palette = "sunny";
    title = "Little Duck's Rainbow Ride";
    chineseTitle = "小鸭子的彩虹滑梯";
    enWord1 = "DUCK";
    zhWord1 = "鸭子";
    pyWord1 = "yā zi";
    phWord1 = "D-UCK";
    enWord2 = "RAINBOW";
    zhWord2 = "彩虹";
    pyWord2 = "cǎi hóng";
    phWord2 = "RAIN-BOW";
    enWord3 = "CLOUD";
    zhWord3 = "白云";
    pyWord3 = "bái yún";
    phWord3 = "CL-OUD";
  }

  return {
    title,
    chineseTitle,
    parentNote: `${name} (age ${childAge}) was imagining "${idea}". This story sparks bilingual language exploration, emotional comfort, and creativity. Encourage ${name} to act out the character with gentle hand movements!`,
    bilingualKeywords: [
      { english: enWord1, phonics: phWord1, chinese: zhWord1, pinyin: pyWord1 },
      { english: enWord2, phonics: phWord2, chinese: zhWord2, pinyin: pyWord2 },
      { english: enWord3, phonics: phWord3, chinese: zhWord3, pinyin: pyWord3 },
    ],
    scenes: [
      {
        caption: `Once upon a time, ${name} imagined: "${idea}".`,
        chineseCaption: `从前，${name} 展开了美妙的想象：“${idea}”。`,
        palette,
        heroEmoji,
        propEmojis: [propEmojis[0], "☀️"],
        settingLabel: "Beginning of the Journey",
      },
      {
        caption: `With a cheerful smile, the little adventurer found a cozy path.`,
        chineseCaption: `带着甜甜的微笑，可爱的小伙伴踏上了一段充满惊喜的旅程。`,
        palette: "meadow",
        heroEmoji: propEmojis[0],
        propEmojis: [heroEmoji, "🌸"],
        settingLabel: "Green Meadow",
      },
      {
        caption: `Gentle breezes danced around, making everything feel light and happy.`,
        chineseCaption: `微风轻轻地吹拂，温暖的阳光让每个人都感到安宁与快乐。`,
        palette: "sunny",
        heroEmoji,
        propEmojis: [propEmojis[1], "✨"],
        settingLabel: "Sparkling Stream",
      },
      {
        caption: `Resting under starry skies, our friend curled up for a cozy dream.`,
        chineseCaption: `夜幕降临，满天繁星闪烁，小伙伴蜷起小身子，甜甜地进入了梦乡。`,
        palette: "starlight",
        heroEmoji: "🌙",
        propEmojis: [heroEmoji, "⭐"],
        settingLabel: "Starry Goodnight",
      },
    ],
    apiKeyNotice: "Illustrated by Little Sprout. To enable unlimited custom AI story generation, add your Gemini API key in Settings > Secrets.",
  };
}

function buildFallbackPhotoDiscovery(childAge: number, childName: string) {
  const name = childName || "Little Explorer";
  return {
    englishWord: "NATURE DISCOVERY",
    phonicsBreakdown: "NA-TURE",
    chineseWord: "自然美景",
    pinyin: "zì rán měi jǐng",
    kidExplanation: "Look at the beautiful trees, castle, and fresh green hills in your photo!",
    funFact: "Trees drink fresh rainwater through their roots and make clean fresh air for us to breathe!",
    teachParentPrompt: `Tell Mommy & Daddy: "Look! In Chinese, big trees are called dà shù (大树) and the park is gōng yuán (公园)!"`,
    category: "Outdoor Explorer",
    apiKeyNotice: "Added to your discovery journal! To enable real-time visual recognition for any photo, add your Gemini API key in Settings > Secrets.",
  };
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

function cleanLyricsForSpeech(text: string): string {
  return text.replace(/[A-Za-z]+(?:-[A-Za-z]+)+/g, (chain) => {
    const parts = chain.split("-");
    if (parts.every((p) => p.length <= 1)) return parts.join(" ");
    if (parts.every((p) => /^[A-Z]+s?$/.test(p))) {
      const lower = parts.map((p) => p.toLowerCase());
      return lower.every((p) => p === lower[0]) ? lower.join(" ") : lower.join("");
    }
    return parts.join(" ");
  });
}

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

    const cleanText = cleanLyricsForSpeech(text.trim()).slice(0, 1200);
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

          const parts = response.candidates?.[0]?.content?.parts || [];
          const audioPart = parts.find((p) => Boolean(p.inlineData?.data));
          base64Audio = audioPart?.inlineData?.data;
          if (base64Audio) break;
        } catch (err) {
          lastError = err;
          const msg = err instanceof Error ? err.message : String(err);
          console.error(`[TTS:${modelName}]`, msg);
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
    console.error("[TTS route error]", status, message);
    res.status(status).json({ error: message });
  }
});

app.post("/api/explore-photo", async (req, res) => {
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

  const age = Number(childAge) || 3;
  const name = childName?.trim() || "Little Explorer";

  if (!process.env.GEMINI_API_KEY) {
    res.status(401).json({ error: "Gemini API key is not configured on the server, so the photo cannot be recognised." });
    return;
  }

  try {
    const ai = getGeminiClient();
    const photoModels = ["gemini-4-hydrogen", "gemini-flash-latest"];
    let response: Awaited<ReturnType<typeof ai.models.generateContent>> | undefined;
    let lastErr: unknown = null;
    for (const photoModel of photoModels) {
      try {
        response = await ai.models.generateContent({
      model: photoModel,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: imageBase64,
            },
          },
          {
            text: `You are a warm, gentle bilingual preschool teacher helping ${name} (age ${age}) learn about the real world around them. Identify the main everyday object in this photo. Give the English word, a clear phonics syllable/sound breakdown with hyphens in uppercase (like "AP-PLE", "TH-OUGHT", "BA-NA-NA", "C-UP"), the Simplified Chinese word, Pinyin with tone marks, a short warm explanation suitable for a ${age}-year-old written like a cheerful teacher talking to the child (use the child's name, short sentences, and one friendly question such as "Can you find another one?"), a delightful fun fact, and a "Teach Mommy & Daddy" prompt so the child can proudly share what they learned with their parents. Never use hyphenated letter lists inside the explanation or fun fact.`,
          },
        ],
      },
      config: {
        ...(photoModel === "gemini-4-hydrogen" ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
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

        if (response?.text) break;
      } catch (modelErr) {
        lastErr = modelErr;
        console.error(`[Explore Photo:${photoModel}]`, modelErr instanceof Error ? modelErr.message : String(modelErr));
      }
    }
    if (!response?.text) {
      throw lastErr ?? new Error("No answer returned for this photo.");
    }

    const parsed = JSON.parse(response.text.trim());
    res.json(parsed);
  } catch (err) {
    console.error("[Explore Photo Error]", err);
    // Honest error: never save a made-up discovery that does not match the child's photo
    const { status, message } = getErrorStatusAndMessage(err);
    res.status(status).json({ error: `${message} Please try the photo again in a moment.` });
  }
});

app.post("/api/imagine-story", async (req, res) => {
  const { childIdea, childAge, childName } = req.body as {
    childIdea?: string;
    childAge?: number;
    childName?: string;
  };

  if (!childIdea || !childIdea.trim()) {
    res.status(400).json({ error: "Tell me a little idea or word to turn into a story." });
    return;
  }

  const age = Number(childAge) || 3;
  const name = childName?.trim() || "Little Storyteller";

  if (!process.env.GEMINI_API_KEY) {
    res.json(buildFallbackStory(childIdea, age, name));
    return;
  }

  try {
    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `A ${age}-year-old child named ${name} is trying to relay this imaginative idea: "${childIdea.trim()}".
Turn this into a cozy 4-scene picture-book story that brings their imagination to life for both the child and their parents.
Keep sentences rhythmic, joyful, and clear for age ${age}. Write each scene caption like a teacher reading aloud to the child: short sentences, sound words, and end scenes 1 to 3 with a small question for the child (for example "Can you guess what happens next?"). Do not use hyphenated letter lists in captions. Include Simplified Chinese translations for each scene, 3 bilingual vocabulary words from the story with phonics breakdowns (like "DR-A-GON"), and a warm "What Your Child Is Imagining" note for parents.`,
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
    console.error("[Imagine Story Error]", err);
    // Graceful fallback so the child's imagination is immediately illustrated
    res.json(buildFallbackStory(childIdea, age, name));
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
