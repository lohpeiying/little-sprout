import {
  ArtworkItem,
  ExerciseRecordingItem,
  ImaginedStoryItem,
  PhotoDiscoveryItem,
  VoiceRecordingItem,
} from '../types';

const DB_NAME = 'little-sprout-studio-db';
const DB_VERSION = 1;

const STORES = {
  voice: 'voiceRecordings',
  exercise: 'exerciseRecordings',
  art: 'artworks',
  stories: 'stories',
  discoveries: 'discoveries',
} as const;

type StoreKey = keyof typeof STORES;

const memoryFallback: Record<string, unknown[]> = {
  voiceRecordings: [],
  exerciseRecordings: [],
  artworks: [],
  stories: [],
  discoveries: [],
};

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        Object.values(STORES).forEach((name) => {
          if (!db.objectStoreNames.contains(name)) {
            db.createObjectStore(name, { keyPath: 'id' });
          }
        });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function putItem<T extends { id: string }>(storeKey: StoreKey, item: T): Promise<void> {
  const storeName = STORES[storeKey];
  const db = await openDb();
  if (!db) {
    const arr = memoryFallback[storeName] as T[];
    memoryFallback[storeName] = [item, ...arr.filter((x) => x.id !== item.id)];
    return;
  }
  await new Promise<void>((resolve) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

async function getAllItems<T extends { createdAt: number }>(storeKey: StoreKey): Promise<T[]> {
  const storeName = STORES[storeKey];
  const db = await openDb();
  if (!db) {
    return ([...(memoryFallback[storeName] as T[])]).sort((a, b) => b.createdAt - a.createdAt);
  }
  return new Promise((resolve) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => {
      const rows = (req.result as T[]) || [];
      resolve(rows.sort((a, b) => b.createdAt - a.createdAt));
    };
    req.onerror = () => resolve([]);
  });
}

async function deleteItem(storeKey: StoreKey, id: string): Promise<void> {
  const storeName = STORES[storeKey];
  const db = await openDb();
  if (!db) {
    memoryFallback[storeName] = (memoryFallback[storeName] as { id: string }[]).filter((x) => x.id !== id);
    return;
  }
  await new Promise<void>((resolve) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export const mediaDb = {
  saveVoice: (item: VoiceRecordingItem) => putItem('voice', item),
  getVoices: () => getAllItems<VoiceRecordingItem>('voice'),
  deleteVoice: (id: string) => deleteItem('voice', id),

  saveExercise: (item: ExerciseRecordingItem) => putItem('exercise', item),
  getExercises: () => getAllItems<ExerciseRecordingItem>('exercise'),
  deleteExercise: (id: string) => deleteItem('exercise', id),

  saveArtwork: (item: ArtworkItem) => putItem('art', item),
  getArtworks: () => getAllItems<ArtworkItem>('art'),
  deleteArtwork: (id: string) => deleteItem('art', id),

  saveStory: (item: ImaginedStoryItem) => putItem('stories', item),
  getStories: () => getAllItems<ImaginedStoryItem>('stories'),
  deleteStory: (id: string) => deleteItem('stories', id),

  saveDiscovery: (item: PhotoDiscoveryItem) => putItem('discoveries', item),
  getDiscoveries: () => getAllItems<PhotoDiscoveryItem>('discoveries'),
  deleteDiscovery: (id: string) => deleteItem('discoveries', id),

  clearChildDiscoveries: async (childId: string): Promise<void> => {
    const discoveries = await getAllItems<PhotoDiscoveryItem>('discoveries');
    await Promise.all(
      discoveries.filter((x) => x.childId === childId).map((x) => deleteItem('discoveries', x.id))
    );
  },

  clearChildStoriesAndArt: async (childId: string): Promise<void> => {
    const [artworks, stories] = await Promise.all([
      getAllItems<ArtworkItem>('art'),
      getAllItems<ImaginedStoryItem>('stories'),
    ]);
    await Promise.all([
      ...artworks.filter((x) => x.childId === childId).map((x) => deleteItem('art', x.id)),
      ...stories.filter((x) => x.childId === childId).map((x) => deleteItem('stories', x.id)),
    ]);
  },

  clearAllExploreStoryArt: async (): Promise<void> => {
    const [artworks, stories, discoveries] = await Promise.all([
      getAllItems<ArtworkItem>('art'),
      getAllItems<ImaginedStoryItem>('stories'),
      getAllItems<PhotoDiscoveryItem>('discoveries'),
    ]);
    await Promise.all([
      ...artworks.map((x) => deleteItem('art', x.id)),
      ...stories.map((x) => deleteItem('stories', x.id)),
      ...discoveries.map((x) => deleteItem('discoveries', x.id)),
    ]);
  },

  deleteChildMedia: async (childId: string): Promise<void> => {
    const [voices, exercises, artworks, stories, discoveries] = await Promise.all([
      getAllItems<VoiceRecordingItem>('voice'),
      getAllItems<ExerciseRecordingItem>('exercise'),
      getAllItems<ArtworkItem>('art'),
      getAllItems<ImaginedStoryItem>('stories'),
      getAllItems<PhotoDiscoveryItem>('discoveries'),
    ]);
    await Promise.all([
      ...voices.filter((x) => x.childId === childId).map((x) => deleteItem('voice', x.id)),
      ...exercises.filter((x) => x.childId === childId).map((x) => deleteItem('exercise', x.id)),
      ...artworks.filter((x) => x.childId === childId).map((x) => deleteItem('art', x.id)),
      ...stories.filter((x) => x.childId === childId).map((x) => deleteItem('stories', x.id)),
      ...discoveries.filter((x) => x.childId === childId).map((x) => deleteItem('discoveries', x.id)),
    ]);
  },
};
