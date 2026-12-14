import type { ObjectDetection } from '@tensorflow-models/coco-ssd';
import type { MobileNet } from '@tensorflow-models/mobilenet';

export interface LocalVisionResult {
  englishWord: string;
  phonicsBreakdown: string;
  chineseWord: string;
  pinyin: string;
  kidExplanation: string;
  funFact: string;
  teachParentPrompt: string;
  category: string;
  detectedLabels?: string[];
  source: 'on-device-ai' | 'dictionary';
}

interface PreschoolObjectEntry {
  keywords: string[];
  englishWord: string;
  phonicsBreakdown: string;
  chineseWord: string;
  pinyin: string;
  kidExplanation: string;
  funFact: string;
  teachParentPrompt: string;
  category: string;
}

const PRESCHOOL_OBJECT_DICTIONARY: PreschoolObjectEntry[] = [
  {
    keywords: ['teddy bear', 'teddy', 'bear', 'brown bear', 'american black bear', 'ice bear', 'plush', 'stuffed'],
    englishWord: 'CUTE BEAR',
    phonicsBreakdown: 'C-U-T-E  B-E-A-R',
    chineseWord: '可爱小熊',
    pinyin: 'kě ài xiǎo xióng',
    kidExplanation: 'Ooh, look! Do you see the cute little bear with round ears and a sweet nose? Would you give this bear a big warm hug?',
    funFact: 'Real bears have thick cozy fur to stay warm and love eating sweet berries and honey!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Look! Bear in Chinese is xiǎo xióng (小熊)!"',
    category: 'Animal & Toy',
  },
  {
    keywords: ['packet', 'tissue', 'toilet tissue', 'paper towel', 'handkerchief', 'wipe', 'wipes', 'wet wipe', 'baby wipes', 'napkin', 'carton', 'lotion', 'soap', 'soap dispenser', 'cream', 'face powder'],
    englishWord: 'BABY WIPES',
    phonicsBreakdown: 'B-A-B-Y  W-I-P-E-S',
    chineseWord: '婴儿湿巾',
    pinyin: 'yīng ér shī jīn',
    kidExplanation: 'Aha! These are gentle wet wipes! We use soft wipes to keep our hands and faces super clean and fresh. Can you show me how you wipe your hands?',
    funFact: 'Washing and wiping our hands washes away tiny invisible germs so we stay healthy and strong!',
    teachParentPrompt: 'Tell Mommy & Daddy: "In Chinese, wet wipes are called shī jīn (湿巾)!"',
    category: 'Everyday Care',
  },
  {
    keywords: ['water bottle', 'bottle', 'pop bottle', 'milk bottle', 'thermos', 'flask', 'water jug'],
    englishWord: 'WATER BOTTLE',
    phonicsBreakdown: 'WA-TER  BOT-TLE',
    chineseWord: '水瓶',
    pinyin: 'shuǐ píng',
    kidExplanation: 'Look! A handy water bottle! Taking little sips of water helps our body feel cool and energized. Ready for a happy sip?',
    funFact: 'Every living thing—plants, puppies, and kids—needs fresh water every day to grow strong!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Water bottle in Chinese is shuǐ píng (水瓶)!"',
    category: 'Daily Habit',
  },
  {
    keywords: ['cup', 'coffee mug', 'mug', 'teacup', 'goblet', 'espresso', 'wineglass'],
    englishWord: 'DRINKING CUP',
    phonicsBreakdown: 'DRINK-ING  C-U-P',
    chineseWord: '水杯',
    pinyin: 'shuǐ bēi',
    kidExplanation: 'Spot on! That is a cup for holding yummy water, milk, or warm tea! Which drink do you like in your cup?',
    funFact: 'Holding a cup carefully with two hands helps build super steady finger muscles!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Cup in Chinese is shuǐ bēi (水杯)!"',
    category: 'Kitchen & Home',
  },
  {
    keywords: ['book', 'book jacket', 'notebook', 'comic book', 'binder', 'menu', 'storybook'],
    englishWord: 'STORY BOOK',
    phonicsBreakdown: 'STO-RY  B-OO-K',
    chineseWord: '故事书',
    pinyin: 'gù shì shū',
    kidExplanation: 'Hooray, a wonderful book! Every page holds colorful pictures and fun adventures waiting for us. What story is inside?',
    funFact: 'Reading together for just 10 minutes a day fills your brain with hundreds of new words!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Book in Chinese is shū (书), and story book is gù shì shū (故事书)!"',
    category: 'Books & Learning',
  },
  {
    keywords: ['apple', 'granny smith'],
    englishWord: 'RED APPLE',
    phonicsBreakdown: 'R-E-D  AP-PLE',
    chineseWord: '红苹果',
    pinyin: 'hóng píng guǒ',
    kidExplanation: 'Yum! A shiny crunchy apple! Listen—crunch, crunch! Do you like red apples or green apples best?',
    funFact: 'Apples float in water because about one-quarter of an apple is actually tiny bubbles of air!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Apple in Chinese is píng guǒ (苹果)!"',
    category: 'Fruit & Food',
  },
  {
    keywords: ['banana'],
    englishWord: 'YELLOW BANANA',
    phonicsBreakdown: 'YEL-LOW  BA-NA-NA',
    chineseWord: '黄香蕉',
    pinyin: 'huáng xiāng jiāo',
    kidExplanation: 'Peel, peel, peel! Look at this bright yellow banana shaped like a happy smile! Can you pretend to peel a banana?',
    funFact: 'Bananas grow pointing up toward the sun in big tropical bunches!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Banana in Chinese is xiāng jiāo (香蕉)!"',
    category: 'Fruit & Food',
  },
  {
    keywords: ['orange', 'lemon', 'citrus', 'mandarin', 'tangerine'],
    englishWord: 'SWEET ORANGE',
    phonicsBreakdown: 'SW-EET  OR-ANGE',
    chineseWord: '甜橙子',
    pinyin: 'tián chéng zi',
    kidExplanation: 'Round and bright like a little sun! This juicy orange smells so fresh and yummy!',
    funFact: 'Oranges are packed with Vitamin C to help keep sniffles far away!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Orange in Chinese is chéng zi (橙子)!"',
    category: 'Fruit & Food',
  },
  {
    keywords: ['strawberry', 'berry'],
    englishWord: 'STRAWBERRY',
    phonicsBreakdown: 'STRAW-BER-RY',
    chineseWord: '红草莓',
    pinyin: 'hóng cǎo méi',
    kidExplanation: 'Look at that sweet red berry! Can you spot all the tiny seeds on the outside?',
    funFact: 'Strawberries are the only fruit that wears its tiny seeds on the outside instead of the inside!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Strawberry in Chinese is cǎo méi (草莓)!"',
    category: 'Fruit & Food',
  },
  {
    keywords: ['car', 'sports car', 'racer', 'cab', 'convertible', 'minivan', 'jeep', 'truck', 'pickup', 'toy car'],
    englishWord: 'TOY CAR',
    phonicsBreakdown: 'T-OY  C-A-R',
    chineseWord: '小汽车',
    pinyin: 'xiǎo qì chē',
    kidExplanation: 'Beep beep, vroom vroom! Look at this cool car ready to zoom along the road! What sound does a car horn make?',
    funFact: 'A car has four round wheels that spin round and round to carry families everywhere!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Car in Chinese is qì chē (汽车)!"',
    category: 'Vehicles & Toys',
  },
  {
    keywords: ['bus', 'school bus', 'trolleybus', 'minibus', 'train', 'mrt', 'subway'],
    englishWord: 'BIG BUS & TRAIN',
    phonicsBreakdown: 'B-U-S  T-R-AI-N',
    chineseWord: '巴士和地铁',
    pinyin: 'bā shì hé dì tiě',
    kidExplanation: 'Choo-choo and beep-beep! Big buses and MRT trains carry lots of friends all around the city!',
    funFact: 'Singapore MRT trains run smoothly on electric tracks above the trees and under the ground!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Bus is bā shì (巴士) and train is dì tiě (地铁)!"',
    category: 'Singapore Transport',
  },
  {
    keywords: ['sports ball', 'ball', 'soccer ball', 'basketball', 'tennis ball', 'volleyball', 'balloon'],
    englishWord: 'BOUNCY BALL',
    phonicsBreakdown: 'BOUN-CY  B-A-LL',
    chineseWord: '弹力球',
    pinyin: 'tán lì qiú',
    kidExplanation: 'Boing, boing! A round bouncy ball! Let’s count 1, 2, 3 high bounces together!',
    funFact: 'Because a ball is a smooth round sphere with air inside, it springs right back up when it hits the floor!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Ball in Chinese is qiú (球)!"',
    category: 'Toy & Play',
  },
  {
    keywords: ['potted plant', 'plant', 'flower', 'daisy', 'pot', 'vase', 'leaf', 'tree', 'succulent'],
    englishWord: 'GREEN PLANT',
    phonicsBreakdown: 'GR-EEN  PL-A-NT',
    chineseWord: '绿色植物',
    pinyin: 'lǜ sè zhí wù',
    kidExplanation: 'Look at those fresh green leaves! Plants drink water and stretch toward the sunlight just like you stretch your arms!',
    funFact: 'Green plants breathe in air we breathe out and make fresh clean oxygen for the whole room!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Plant in Chinese is zhí wù (植物) and leaf is shù yè (树叶)!"',
    category: 'Nature & Home',
  },
  {
    keywords: ['cat', 'tabby', 'persian cat', 'siamese cat', 'egyptian cat', 'kitten', 'tiger cat'],
    englishWord: 'CUTE CAT',
    phonicsBreakdown: 'C-U-T-E  C-A-T',
    chineseWord: '小猫咪',
    pinyin: 'xiǎo māo mī',
    kidExplanation: 'Meow! Look at that adorable kitty cat! Can you wiggle your fingers like cat whiskers?',
    funFact: 'Cats use their long whiskers like magic rulers to measure if they can fit through cozy spaces!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Cat in Chinese is xiǎo māo (小猫)!"',
    category: 'Animals',
  },
  {
    keywords: ['dog', 'puppy', 'golden retriever', 'labrador', 'poodle', 'beagle', 'chihuahua', 'pug', 'corgi'],
    englishWord: 'HAPPY DOG',
    phonicsBreakdown: 'HAP-PY  D-O-G',
    chineseWord: '小狗狗',
    pinyin: 'xiǎo gǒu gǒu',
    kidExplanation: 'Woof woof! Look at the friendly puppy! When dogs are super happy, what do they do with their tails?',
    funFact: 'A dog’s nose print is totally unique—just like your fingerprints!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Dog in Chinese is xiǎo gǒu (小狗)!"',
    category: 'Animals',
  },
  {
    keywords: ['bird', 'duck', 'owl', 'parrot', 'sparrow', 'pigeon', 'chick'],
    englishWord: 'LITTLE BIRD',
    phonicsBreakdown: 'LIT-TLE  B-IR-D',
    chineseWord: '小鸟',
    pinyin: 'xiǎo niǎo',
    kidExplanation: 'Tweet, tweet! Look at this feathered friend! Can you flap your arms gently like bird wings?',
    funFact: 'Birds have hollow bones filled with tiny air spaces so they are super light for flying!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Little bird in Chinese is xiǎo niǎo (小鸟)!"',
    category: 'Animals',
  },
  {
    keywords: ['cell phone', 'phone', 'smartphone', 'iphone', 'cellular telephone', 'remote'],
    englishWord: 'PHONE',
    phonicsBreakdown: 'PH-O-NE',
    chineseWord: '手机',
    pinyin: 'shǒu jī',
    kidExplanation: 'Ring, ring! That’s a phone! Mommy and Daddy use it to take cute photos of you and call Grandma and Grandpa!',
    funFact: 'Phones help us talk to loved ones far away and capture happy family memories!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Phone in Chinese is shǒu jī (手机)!"',
    category: 'Everyday Tech',
  },
  {
    keywords: ['keyboard', 'computer keyboard', 'typewriter', 'laptop', 'notebook computer', 'mouse', 'monitor', 'screen', 'tv'],
    englishWord: 'KEYBOARD',
    phonicsBreakdown: 'KEY-B-OARD',
    chineseWord: '键盘',
    pinyin: 'jiàn pán',
    kidExplanation: 'Tap, tap, tap! Look at all those neat little letter buttons on the keyboard! Can you spot the letter A or your name’s first letter?',
    funFact: 'Every single button on a keyboard sends a secret letter signal to the computer!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Keyboard in Chinese is jiàn pán (键盘)!"',
    category: 'Everyday Tech',
  },
  {
    keywords: ['bowl', 'soup bowl', 'plate', 'dish'],
    englishWord: 'YUMMY BOWL',
    phonicsBreakdown: 'YUM-MY  B-OW-L',
    chineseWord: '小碗',
    pinyin: 'xiǎo wǎn',
    kidExplanation: 'Mmm! A cozy round bowl for warm rice, soup, or fresh berries! What yummy food goes inside?',
    funFact: 'Round bowls hold yummy food safely inside so nothing spills out while we eat!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Bowl in Chinese is wǎn (碗)!"',
    category: 'Kitchen & Home',
  },
  {
    keywords: ['spoon', 'wooden spoon', 'ladle', 'fork', 'chopsticks'],
    englishWord: 'SPOON',
    phonicsBreakdown: 'SP-OO-N',
    chineseWord: '勺子',
    pinyin: 'sháo zi',
    kidExplanation: 'Scoop, scoop! A handy spoon to help us eat yummy soup, yogurt, and rice all by ourselves!',
    funFact: 'People have carved spoons from wood and shells for thousands of years!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Spoon in Chinese is sháo zi (勺子)!"',
    category: 'Kitchen & Home',
  },
  {
    keywords: ['toothbrush', 'brush'],
    englishWord: 'TOOTHBRUSH',
    phonicsBreakdown: 'TOOTH-BRUSH',
    chineseWord: '牙刷',
    pinyin: 'yá shuā',
    kidExplanation: 'Brush, brush, sparkle! A toothbrush keeps all our little teeth shiny, white, and happy!',
    funFact: 'Brushing gently in little circles for 2 minutes chases away sleepy sugar bugs!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Toothbrush in Chinese is yá shuā (牙刷)!"',
    category: 'Daily Habit',
  },
  {
    keywords: ['shoe', 'sneaker', 'running shoe', 'sandal', 'boot', 'sock'],
    englishWord: 'SHOES',
    phonicsBreakdown: 'SH-OE-S',
    chineseWord: '鞋子',
    pinyin: 'xié zi',
    kidExplanation: 'Stomp, stomp! Shoes keep our toes cozy and safe when we run, jump, and explore outside!',
    funFact: 'Left shoe and right shoe are mirror twins made especially to hug each foot!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Shoes in Chinese is xié zi (鞋子)!"',
    category: 'Clothes & Gear',
  },
  {
    keywords: ['backpack', 'bag', 'handbag', 'purse', 'suitcase'],
    englishWord: 'BACKPACK',
    phonicsBreakdown: 'BACK-PACK',
    chineseWord: '小书包',
    pinyin: 'xiǎo shū bāo',
    kidExplanation: 'Zip, zip! A handy bag or backpack to carry snacks, water bottles, and favorite toys on trips!',
    funFact: 'Wearing both straps of a backpack spreads the weight evenly so your shoulders stay happy!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Backpack in Chinese is shū bāo (书包)!"',
    category: 'Clothes & Gear',
  },
  {
    keywords: ['chair', 'rocking chair', 'stool', 'couch', 'sofa', 'armchair', 'pillow', 'cushion', 'bed'],
    englishWord: 'COZY CHAIR',
    phonicsBreakdown: 'CO-ZY  CH-AIR',
    chineseWord: '椅子',
    pinyin: 'yǐ zi',
    kidExplanation: 'Look! A comfy seat to sit nicely when reading story books or resting after playtime!',
    funFact: 'Four sturdy legs keep a chair balanced steady on the floor!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Chair in Chinese is yǐ zi (椅子)!"',
    category: 'Home & Room',
  },
  {
    keywords: ['clock', 'wall clock', 'watch', 'analog clock', 'digital clock'],
    englishWord: 'CLOCK',
    phonicsBreakdown: 'CL-O-CK',
    chineseWord: '时钟',
    pinyin: 'shí zhōng',
    kidExplanation: 'Tick-tock, tick-tock! Look at the clock telling us when it is time to play, eat lunch, or sleep!',
    funFact: 'A round clock face shows numbers 1 all the way to 12 in a neat circle!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Clock in Chinese is shí zhōng (时钟)!"',
    category: 'Home & Room',
  },
  {
    keywords: ['cake', 'cupcake', 'donut', 'cookie', 'bread', 'toast', 'kaya toast', 'sandwich', 'pastry', 'muffin'],
    englishWord: 'YUMMY TREAT',
    phonicsBreakdown: 'YUM-MY  TR-EAT',
    chineseWord: '小点心',
    pinyin: 'xiǎo diǎn xin',
    kidExplanation: 'Mmm, smell that yummy snack! Bread and treats give us joyful energy to play and learn!',
    funFact: 'Bakers mix flour, water, and warmth in the oven to make bread fluffy and soft!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Snack in Chinese is diǎn xin (点心)!"',
    category: 'Fruit & Food',
  },
  {
    keywords: ['umbrella', 'parasol'],
    englishWord: 'UMBRELLA',
    phonicsBreakdown: 'UM-BREL-LA',
    chineseWord: '雨伞',
    pinyin: 'yǔ sǎn',
    kidExplanation: 'Pop open! An umbrella keeps raindrops off our head like a tiny colorful roof!',
    funFact: 'Rainy days in Singapore make plants green and cool—and umbrellas keep us dry!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Umbrella in Chinese is yǔ sǎn (雨伞)!"',
    category: 'Weather & Outdoors',
  },
  {
    keywords: ['glasses', 'sunglasses', 'eyeglasses'],
    englishWord: 'GLASSES',
    phonicsBreakdown: 'GLAS-SES',
    chineseWord: '眼镜',
    pinyin: 'yǎn jìng',
    kidExplanation: 'Peek-a-boo! Look at those glasses! They help eyes see tiny details or block bright sunshine!',
    funFact: 'Curved lenses inside glasses gently bend light so everything looks super sharp and clear!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Glasses in Chinese is yǎn jìng (眼镜)!"',
    category: 'Clothes & Gear',
  },
  {
    keywords: ['merlion'],
    englishWord: 'MERLION',
    phonicsBreakdown: 'MER-LI-ON',
    chineseWord: '鱼尾狮',
    pinyin: 'yú wěi shī',
    kidExplanation: 'Roar and splash! It’s Singapore’s famous Merlion with a brave lion head and a shimmering fish tail!',
    funFact: 'The Merlion welcomes visitors by Marina Bay and celebrates Singapore’s name “Lion City”!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Merlion in Chinese is yú wěi shī (鱼尾狮)!"',
    category: 'Singapore Icon',
  },
  {
    keywords: ['otter', 'river otter'],
    englishWord: 'RIVER OTTER',
    phonicsBreakdown: 'RI-VER  OT-TER',
    chineseWord: '水獭',
    pinyin: 'shuǐ tǎ',
    kidExplanation: 'Splash, splash! Playful Singapore river otters love swimming together with their whole family!',
    funFact: 'Otters sometimes hold paws while floating in the water so they don’t drift apart!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Otter in Chinese is shuǐ tǎ (水獭)!"',
    category: 'Singapore Wildlife',
  },
  {
    keywords: ['durian'],
    englishWord: 'DURIAN',
    phonicsBreakdown: 'DU-RI-AN',
    chineseWord: '榴莲',
    pinyin: 'liú lián',
    kidExplanation: 'Whoa, look at those spiky green bumps! That is the King of Fruits in Singapore—Durian!',
    funFact: 'Even though the outside shell is spiky, inside is super soft, creamy, and sweet!',
    teachParentPrompt: 'Tell Mommy & Daddy: "Durian in Chinese is liú lián (榴莲)!"',
    category: 'Singapore Food',
  },
];

let cocoPromise: Promise<ObjectDetection> | null = null;
let mobilenetPromise: Promise<MobileNet> | null = null;
let tfReadyPromise: Promise<void> | null = null;

async function ensureTfReady() {
  if (!tfReadyPromise) {
    tfReadyPromise = import('@tensorflow/tfjs')
      .then((tf) => tf.ready())
      .catch(() => {
        // ignore backend init quirks
      });
  }
  await tfReadyPromise;
}

async function getCocoModel() {
  await ensureTfReady();
  if (!cocoPromise) {
    cocoPromise = import('@tensorflow-models/coco-ssd')
      .then((m) => m.load())
      .catch((err) => {
        cocoPromise = null;
        throw err;
      });
  }
  return cocoPromise;
}

async function getMobileNetModel() {
  await ensureTfReady();
  if (!mobilenetPromise) {
    mobilenetPromise = import('@tensorflow-models/mobilenet')
      .then((m) => m.load({ version: 2, alpha: 1.0 }))
      .catch((err) => {
        mobilenetPromise = null;
        throw err;
      });
  }
  return mobilenetPromise;
}

function toPhonicsSyllables(text: string): string {
  const clean = text.trim().toUpperCase().replace(/[^A-Z\s]/g, '');
  if (!clean) return 'DIS-COV-ERY';
  return clean
    .split(/\s+/)
    .map((word) => {
      if (word.length <= 3) return word.split('').join('-');
      return word.match(/.{1,3}/g)?.join('-') || word;
    })
    .join('  ');
}

function findDictionaryMatch(rawLabels: string[]): PreschoolObjectEntry | null {
  for (const label of rawLabels) {
    const normalized = label.toLowerCase().trim();
    if (!normalized) continue;
    // Exact or phrase match first
    for (const entry of PRESCHOOL_OBJECT_DICTIONARY) {
      if (entry.keywords.some((k) => normalized === k || normalized.includes(k) || k.includes(normalized))) {
        return entry;
      }
    }
    // Token word match
    const tokens = normalized.split(/[\s,/_-]+/).filter((t) => t.length >= 3);
    for (const entry of PRESCHOOL_OBJECT_DICTIONARY) {
      if (entry.keywords.some((k) => tokens.some((tok) => k.split(' ').includes(tok)))) {
        return entry;
      }
    }
  }
  return null;
}

export function explainItemForChild(
  itemName: string,
  childName = 'Little Explorer',
  childAge = 3
): LocalVisionResult {
  const clean = itemName.trim();
  const dictMatch = findDictionaryMatch([clean]);
  if (dictMatch) {
    return {
      ...dictMatch,
      detectedLabels: [clean],
      source: 'dictionary',
    };
  }

  const upper = clean.toUpperCase() || 'WONDER OBJECT';
  const phonics = toPhonicsSyllables(upper);
  return {
    englishWord: upper,
    phonicsBreakdown: phonics,
    chineseWord: '宝贝物品',
    pinyin: 'bǎo bèi wù pǐn',
    kidExplanation: `Ooh, look closely, ${childName}! You spotted a ${clean.toLowerCase()}! What color and shape is your ${clean.toLowerCase()}?`,
    funFact: `Exploring everyday things like a ${clean.toLowerCase()} helps a ${childAge}-year-old curious mind learn new words fast!`,
    teachParentPrompt: `Tell Mommy & Daddy: "Look what I found! It is a ${clean.toLowerCase()}—say ${phonics.replace(/-/g, ' ')}!"`,
    category: 'Real-World Discovery',
    detectedLabels: [clean],
    source: 'dictionary',
  };
}

function loadImageElement(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode photo image.'));
    img.src = dataUrl;
  });
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      window.setTimeout(() => reject(new Error('Local vision timed out')), ms)
    ),
  ]);
}

export async function detectPhotoLocally(
  dataUrl: string,
  childName = 'Little Explorer',
  childAge = 3
): Promise<LocalVisionResult> {
  const img = await loadImageElement(dataUrl);

  const rawLabels: string[] = [];
  let nonPersonCocoLabels: string[] = [];

  try {
    const [cocoRes, mobileRes] = await withTimeout(
      Promise.allSettled([
        getCocoModel().then((m) => m.detect(img, 5, 0.25)),
        getMobileNetModel().then((m) => m.classify(img, 5)),
      ]),
      14000
    );

    if (cocoRes.status === 'fulfilled' && Array.isArray(cocoRes.value)) {
      const sorted = [...cocoRes.value].sort((a, b) => b.score - a.score);
      nonPersonCocoLabels = sorted
        .filter((d) => d.class.toLowerCase() !== 'person')
        .map((d) => d.class);
      rawLabels.push(...nonPersonCocoLabels);
    }

    if (mobileRes.status === 'fulfilled' && Array.isArray(mobileRes.value)) {
      for (const pred of mobileRes.value) {
        if (pred.probability >= 0.08) {
          const parts = pred.className.split(',').map((s) => s.trim());
          rawLabels.push(...parts);
        }
      }
    }
  } catch (err) {
    console.warn('[LocalVision]', err);
  }

  // Try matching detected labels against rich preschool bilingual dictionary
  const dictMatch = findDictionaryMatch(rawLabels);
  if (dictMatch) {
    return {
      ...dictMatch,
      detectedLabels: rawLabels.slice(0, 4),
      source: 'on-device-ai',
    };
  }

  // If on-device AI found a specific object label that isn't in our dictionary yet
  const bestSpecificLabel = nonPersonCocoLabels[0] || rawLabels[0];
  if (bestSpecificLabel) {
    const cleanedLabel = bestSpecificLabel.replace(/_/g, ' ').trim();
    const formatted = explainItemForChild(cleanedLabel, childName, childAge);
    return {
      ...formatted,
      detectedLabels: rawLabels.slice(0, 4),
      source: 'on-device-ai',
    };
  }

  throw new Error('Could not clearly spot an object in that photo. Try moving closer in brighter light or type what it is below!');
}

export function createItemCardDataUrl(emoji: string, title: string, bg = '#FDF4E3'): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320" viewBox="0 0 480 320">
    <rect width="480" height="320" rx="24" fill="${bg}" />
    <text x="240" y="165" font-size="110" text-anchor="middle" dominant-baseline="middle">${emoji}</text>
    <text x="240" y="268" font-family="sans-serif" font-size="24" font-weight="700" fill="#2B241D" text-anchor="middle">${title}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
