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

function buildFallbackPhotoDiscovery(childAge: number, childName: string, imageBase64?: string) {
  const name = childName || "Little Explorer";
  const fallbackItems = [
    {
      englishWord: "CUTE BEAR",
      phonicsBreakdown: "C-U-T-E  B-E-A-R",
      chineseWord: "可爱小熊",
      pinyin: "kě ài xiǎo xióng",
      kidExplanation: "Look at this friendly brown bear friend with soft fur and big warm eyes!",
      funFact: "Bears love eating sweet honey and berries in the forest, and love giving big cozy hugs!",
      teachParentPrompt: `Tell Mommy & Daddy: "In Chinese, a cute bear is called xiǎo xióng (小熊)!"`,
      category: "Animal & Toy",
    },
    {
      englishWord: "JUICY APPLE",
      phonicsBreakdown: "J-U-I-C-Y  A-P-P-L-E",
      chineseWord: "红苹果",
      pinyin: "hóng píng guǒ",
      kidExplanation: "A bright, shiny red apple that is sweet, crunchy, and very healthy to eat!",
      funFact: "Apples grow on big trees and float in water because they are full of tiny air bubbles!",
      teachParentPrompt: `Tell Mommy & Daddy: "In Chinese, a red apple is called píng guǒ (苹果)!"`,
      category: "Fruit & Food",
    },
    {
      englishWord: "STORY BOOK",
      phonicsBreakdown: "S-T-O-R-Y  B-O-O-K",
      chineseWord: "故事书",
      pinyin: "gù shì shū",
      kidExplanation: "A wonderful book full of magical adventures, colorful pictures, and exciting stories!",
      funFact: "Reading books every day helps our brains grow super smart and sparks our imagination!",
      teachParentPrompt: `Tell Mommy & Daddy: "In Chinese, a story book is called gù shì shū (故事书)!"`,
      category: "Book & Learning",
    },
    {
      englishWord: "TOY CAR",
      phonicsBreakdown: "T-O-Y  C-A-R",
      chineseWord: "玩具车",
      pinyin: "wán jù chē",
      kidExplanation: "Vroom vroom! A speedy little toy car ready to zoom across the room on new adventures!",
      funFact: "Wheels are one of the most important inventions in human history that help us travel far!",
      teachParentPrompt: `Tell Mommy & Daddy: "In Chinese, a toy car is called wán jù chē (玩具车)!"`,
      category: "Toy & Fun",
    },
    {
      englishWord: "GREEN PLANT",
      phonicsBreakdown: "G-R-E-E-N  P-L-A-N-T",
      chineseWord: "绿色植物",
      pinyin: "lǜ sè zhí wù",
      kidExplanation: "A lovely living plant with leafy green stems soaking up warm sunshine!",
      funFact: "Plants drink water from the soil and breathe in sunshine to make fresh clean air for us!",
      teachParentPrompt: `Tell Mommy & Daddy: "In Chinese, green plants are called lǜ zhí (绿植)!"`,
      category: "Nature & Home",
    },
    {
      englishWord: "DRINKING CUP",
      phonicsBreakdown: "D-R-I-N-K-I-N-G  C-U-P",
      chineseWord: "水杯",
      pinyin: "shuǐ bēi",
      kidExplanation: "A handy cup for holding refreshing water to keep us hydrated and energetic!",
      funFact: "Our bodies are made mostly of water, so drinking water helps us run, jump, and play!",
      teachParentPrompt: `Tell Mommy & Daddy: "In Chinese, a drinking cup is called shuǐ bēi (水杯)!"`,
      category: "Everyday Object",
    },
    {
      englishWord: "BOUNCY BALL",
      phonicsBreakdown: "B-O-U-N-C-Y  B-A-L-L",
      chineseWord: "弹力球",
      pinyin: "dán lì qiú",
      kidExplanation: "A round, bouncy ball that loves to leap up high when you toss it gently!",
      funFact: "Round spheres roll easily and bounce because stored energy springs back into action!",
      teachParentPrompt: `Tell Mommy & Daddy: "In Chinese, a ball is called qiú (球)!"`,
      category: "Toy & Play",
    },
  ];

  let index = 0;
  if (imageBase64) {
    let hash = 0;
    for (let i = 0; i < Math.min(imageBase64.length, 300); i++) {
      hash = (hash * 31 + imageBase64.charCodeAt(i)) % 1000000;
    }
    index = Math.abs(hash) % fallbackItems.length;
  } else {
    index = Math.floor(Math.random() * fallbackItems.length);
  }

  const chosen = fallbackItems[index];
  return {
    ...chosen,
    apiKeyNotice: "Added to your discovery journal! To enable real-time visual recognition for any photo, add your Gemini API key in Settings > Secrets.",
  };
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

const ttsServerCache = new Map<string, string>();
let geminiCreditsDepletedUntil = 0;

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

    const cleanText = text
      .trim()
      .slice(0, 1200)
      .replace(/\b([A-Za-z](?:-[A-Za-z]){2,})\b/g, (m) => m.split("-").join(" "))
      .replace(/\b([A-Za-z]+(?:-[A-Za-z]+)+)\b/g, (m) => {
        const parts = m.split("-");
        const lower = parts.map((p) => p.toLowerCase());
        if (parts.length === 2 && lower[0] === lower[1]) return lower.join(" ");
        if (parts.some((p) => p.length >= 2 && p === p.toUpperCase())) return lower.join("");
        return parts.join(" ");
      });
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
          ? "请用标准清晰、充满鼓励的中国普通话女幼师声音，放慢语速、温柔自然地读出每个汉字和拼音声调，咬字清晰。"
          : isSinging
          ? `你是一位温柔甜美、富有音乐感的幼儿园老师，正在清亮悠扬地演唱中文儿歌${zhSongHint}，字正腔圆、旋律感强、温柔悦耳。`
          : "请用极其温柔亲切、充满鼓励与欢笑的中国普通话女幼师声音自然生动地朗读，互动感十足。"
        : ttsMode === "phonicsSlow"
        ? "Warm, gentle female preschool teacher pronouncing each English word slowly and clearly for young children with encouragement."
        : isSinging
        ? `Warm, melodic female kindergarten music teacher gently singing this children's song${enSongHint} smoothly on tune with clear joyful phrasing.`
        : "Warm, cheerful, expressive preschool teacher speaking enthusiastically and interactively for young children.";

    const finalStyle =
      detectedLang === "zh"
        ? style && /[\u4e00-\u9fff]/.test(style)
          ? style.trim()
          : defaultStyle
        : style?.trim() || defaultStyle;

    const ttsInputText = cleanText;

    const cacheKey = `v5::${detectedLang}::${ttsMode || (singing ? "sing" : "speak")}::${chosenVoice}::${cleanSongTitle}::${finalStyle}::${cleanText}`;
    const cached = ttsServerCache.get(cacheKey);
    if (cached) {
      res.json({ audioBase64: cached, mimeType: "audio/wav" });
      return;
    }

    if (Date.now() < geminiCreditsDepletedUntil || !process.env.GEMINI_API_KEY) {
      res.json({ fallback: true, warning: "Using interactive local teacher voice." });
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
          const isCreditsDepleted = msg.includes("402") || msg.includes("prepayment credits");
          if (isCreditsDepleted) {
            geminiCreditsDepletedUntil = Date.now() + 60_000;
            res.json({ fallback: true, warning: "Using interactive local teacher voice." });
            return;
          }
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
    if (status === 402 || status === 429 || message.includes("RESOURCE_EXHAUSTED") || message.includes("402") || message.includes("429")) {
      res.json({ fallback: true, warning: "Gemini API credits depleted or rate-limited. Falling back to browser speech synthesis." });
      return;
    }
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

  if (!process.env.GEMINI_API_KEY || Date.now() < geminiCreditsDepletedUntil) {
    res.json({ fallback: true, reason: "local_vision" });
    return;
  }

  try {
    const ai = getGeminiClient();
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
            text: `You are an extremely cheerful, warm, enthusiastic, and interactive bilingual preschool teacher talking directly to ${name} with playful excitement! Look closely at the image content. Identify the exact primary object, toy, plushie, animal, or household item in this photo (e.g., if it is a bear, plush toy, baby wipes, book, fruit, or household item, identify THAT exact item; never default to generic "Nature Discovery" unless it is actually outdoor nature/plants). Give the English word, a clear phonics syllable breakdown in uppercase, the Simplified Chinese word, Pinyin with tone marks, an interactive warm explanation suitable for a ${age}-year-old (ending with a fun question for the child), a delightful fun fact, an enthusiastic "Teach Mommy & Daddy" prompt, and a category.`,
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
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("402") || msg.includes("prepayment credits")) {
      geminiCreditsDepletedUntil = Date.now() + 60_000;
    }
    console.error("[Explore Photo Error]", err);
    res.json({ fallback: true, reason: "local_vision" });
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
      contents: `You are a magical, theatrical, highly enthusiastic kindergarten storyteller telling a cozy imaginative story to ${name} (age ${age}) with dramatic flair and joyful warmth! The child's wonderful idea is: "${childIdea.trim()}".
Turn this into a 4-scene picture-book story that brings their imagination to life.
Keep sentences rhythmic, interactive, and delightful for age ${age}, directly inviting ${name} to imagine along. Include Simplified Chinese translations for each scene, 3 bilingual vocabulary words from the story with phonics breakdowns, and a warm "What Your Child Is Imagining" note for parents.`,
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

function buildFallbackParentInsights(childName: string, childAge: number) {
  const name = childName || "Your child";
  return {
    overallSummary: `${name} (age ${childAge}) is making wonderful progress exploring bilingual phonics, numbers, and interactive stories! Keep up the great balanced screen time.`,
    strengths: ["Enthusiastic participation in word canvas and phonics matching", "Joyful engagement with bilingual songs and storytelling"],
    growthFocus: ["Practicing daily consistency with playful word sessions", "Recording voice stories to share with family"],
    weeklySuggestions: [
      {
        area: "English Phonics & Vocabulary",
        title: "Sound & Match Adventure",
        inAppPractice: "Play Matching Cards and Word Canvas daily.",
        screenFreeIdea: "Point out 3 objects around the house and sound out their first letters together.",
      },
      {
        area: "Mandarin Chinese & Pinyin",
        title: "Daily Bilingual Songs",
        inAppPractice: "Sing along with the Teacher Sing-Along songs.",
        screenFreeIdea: "Count fruits or stairs in Mandarin (yi, er, san) during snack time.",
      },
      {
        area: "Singapore MOH/HPB Screen Time",
        title: "Balanced Play & Movement",
        inAppPractice: "Use Move & Stretch between learning sessions.",
        screenFreeIdea: "Enjoy outdoor play at a neighborhood park for 30 minutes.",
      },
    ],
  };
}

app.post("/api/parent-insights", async (req, res) => {
  const { childName, childAge, ageTierLabel, stats, masteredWords, screenMinutesToday } = req.body as {
    childName?: string;
    childAge?: number;
    ageTierLabel?: string;
    stats?: Record<string, number>;
    masteredWords?: string[];
    screenMinutesToday?: number;
  };

  const name = childName || "Child";
  const age = Number(childAge) || 3;

  if (!process.env.GEMINI_API_KEY) {
    res.json(buildFallbackParentInsights(name, age));
    return;
  }

  try {
    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `You are an early childhood bilingual education specialist advising a mother in Singapore.
Child: ${name}, Age ${age} (${ageTierLabel || "Explorer"}).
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
    console.error("[Parent Insights Error]", err);
    res.json(buildFallbackParentInsights(name, age));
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
