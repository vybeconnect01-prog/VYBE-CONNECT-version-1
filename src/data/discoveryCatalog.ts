import {
  OFFICIAL_VYBE_HANDLE,
  OFFICIAL_VYBE_NAME,
  OFFICIAL_VYBE_UID,
} from '../utils/verification';

export interface BaselineCreatorRecord {
  uid: string;
  handle: string;
  name: string;
  initials: string;
  bio: string;
  city: string;
  country: string;
  language: string;
  specialty: string;
  interests: string[];
  followersCountNum: number;
  followersDisplay: string;
  viewsCountNum: number;
  verified: boolean;
  isMusicCreator: boolean;
  isNewCreator?: boolean;
}

export const BASELINE_CREATORS: BaselineCreatorRecord[] = [
  {
    uid: OFFICIAL_VYBE_UID,
    handle: OFFICIAL_VYBE_HANDLE,
    name: OFFICIAL_VYBE_NAME,
    initials: 'VC',
    bio: 'Official Vybe Connect account · Platform updates, creator spotlights, safety announcements & community highlights.',
    city: 'Nairobi, KE',
    country: 'Kenya',
    language: 'English / Swahili',
    specialty: 'Official Vybe Connect Updates',
    interests: ['Music', 'Technology', 'Creativity', 'Entertainment', 'Business'],
    followersCountNum: 250000,
    followersDisplay: '250K',
    viewsCountNum: 12400000,
    verified: true,
    isMusicCreator: false,
  },
  {
    uid: 'creator-zuri',
    handle: '@zuri_decks',
    name: 'Zuri Decks',
    initials: 'ZD',
    bio: 'Amapiano DJ & live rooftop set producer out of Maboneng. Open to collaborating with vocalists and visual artists.',
    city: 'Johannesburg, ZA',
    country: 'South Africa',
    language: 'English / Zulu',
    specialty: 'Amapiano & Rooftop Sets',
    interests: ['Music', 'Entertainment', 'Creativity'],
    followersCountNum: 128400,
    followersDisplay: '128.4K',
    viewsCountNum: 4800000,
    verified: true,
    isMusicCreator: true,
  },
  {
    uid: 'creator-nbo',
    handle: '@dj_kairo_nbo',
    name: 'Kairo Sessions',
    initials: 'DK',
    bio: 'Nairobi Afro-House selector & live skyline session host curating late-night electronic sets across East Africa.',
    city: 'Nairobi, KE',
    country: 'Kenya',
    language: 'English / Swahili',
    specialty: 'Nairobi Afro-House Live',
    interests: ['Music', 'Entertainment', 'Technology'],
    followersCountNum: 94600,
    followersDisplay: '94.6K',
    viewsCountNum: 3600000,
    verified: true,
    isMusicCreator: true,
  },
  {
    uid: 'creator-tobi',
    handle: '@tobiwaves',
    name: 'Tobi Waves',
    initials: 'TW',
    bio: 'Bedroom studio synth architect crafting Afro-synth grooves, stems, and creator production breakdowns.',
    city: 'Lagos, NG',
    country: 'Nigeria',
    language: 'English / Yoruba',
    specialty: 'Bedroom Studio Beats',
    interests: ['Technology', 'Music', 'Creativity'],
    followersCountNum: 71200,
    followersDisplay: '71.2K',
    viewsCountNum: 2900000,
    verified: true,
    isMusicCreator: true,
  },
  {
    uid: 'creator-mila',
    handle: '@milasolaire',
    name: 'Mila Solaire',
    initials: 'MS',
    bio: 'Contemporary digital portrait artist exploring Afrofuturist palettes, studio timelapses, and warm editorial lighting.',
    city: 'Lagos, NG',
    country: 'Nigeria',
    language: 'English / Yoruba',
    specialty: 'Contemporary Digital Art',
    interests: ['Art', 'Creativity', 'Lifestyle'],
    followersCountNum: 58900,
    followersDisplay: '58.9K',
    viewsCountNum: 2100000,
    verified: false,
    isMusicCreator: true,
  },
  {
    uid: 'creator-amina',
    handle: '@amina.ke',
    name: 'Amina Hassan',
    initials: 'AH',
    bio: 'Tech founder & EdTech storyteller building digital skills communities in East Africa.',
    city: 'Nairobi, KE',
    country: 'Kenya',
    language: 'English / Swahili',
    specialty: 'EdTech & Startup Stories',
    interests: ['Technology', 'Education', 'Business'],
    followersCountNum: 24500,
    followersDisplay: '24.5K',
    viewsCountNum: 620000,
    verified: true,
    isMusicCreator: false,
    isNewCreator: true,
  },
  {
    uid: 'creator-kofi',
    handle: '@kofi_builds',
    name: 'Kofi Mensah',
    initials: 'KM',
    bio: 'Indie game creator and esports commentator hosting weekly community tournaments.',
    city: 'Accra, GH',
    country: 'Ghana',
    language: 'English / Twi',
    specialty: 'Indie Gaming & Tournaments',
    interests: ['Gaming', 'Technology', 'Sports'],
    followersCountNum: 12800,
    followersDisplay: '12.8K',
    viewsCountNum: 340000,
    verified: false,
    isMusicCreator: false,
    isNewCreator: true,
  },
];

export interface BaselineSoundMetadata {
  id: string;
  title: string;
  artist: string;
  genre: string;
  durationSec: number;
  usesCount: number;
  playsCount: number;
  savesCount: number;
  uploaderHandle: string;
}

export const BASELINE_SOUNDS: BaselineSoundMetadata[] = [
  {
    id: 'snd-kilimani',
    title: 'Kilimani Sunrise',
    artist: 'Zuri Decks',
    genre: 'Afrobeats',
    durationSec: 162,
    usesCount: 48000,
    playsCount: 96000,
    savesCount: 12000,
    uploaderHandle: '@zuri_decks',
  },
  {
    id: 'snd-kizomba',
    title: 'Kizomba Slow',
    artist: 'Mila Solaire',
    genre: 'Kizomba',
    durationSec: 198,
    usesCount: 33000,
    playsCount: 66000,
    savesCount: 8250,
    uploaderHandle: '@milasolaire',
  },
  {
    id: 'snd-percussion',
    title: 'Market Percussion',
    artist: 'Tobi Waves',
    genre: 'Percussion',
    durationSec: 145,
    usesCount: 22000,
    playsCount: 44000,
    savesCount: 5500,
    uploaderHandle: '@tobiwaves',
  },
  {
    id: 'snd-maboneng',
    title: 'Maboneng Dubplate',
    artist: 'Zuri Decks',
    genre: 'Amapiano',
    durationSec: 214,
    usesCount: 19000,
    playsCount: 38000,
    savesCount: 4750,
    uploaderHandle: '@zuri_decks',
  },
  {
    id: 'snd-nbo-midnight',
    title: 'Nairobi Midnight',
    artist: 'DJ Kairo',
    genre: 'Afro-Synth',
    durationSec: 184,
    usesCount: 14000,
    playsCount: 28000,
    savesCount: 3500,
    uploaderHandle: '@dj_kairo_nbo',
  },
];

export interface BaselineVideoMetadata {
  id: string;
  authorUid: string;
  authorName: string;
  handle: string;
  category: string;
  hashtags: string[];
  sound: string;
  soundId?: string;
  caption: string;
  likes: number;
  shares: number;
  commentsCount: number;
  saves: number;
  reposts: number;
  views: number;
  watchTimeScore: number;
}

export const BASELINE_VIDEOS: BaselineVideoMetadata[] = [
  {
    id: 'v1',
    authorUid: 'creator-zuri',
    authorName: 'Zuri Decks',
    handle: '@zuri_decks',
    category: 'Music',
    hashtags: ['#Amapiano', '#JoburgNights', '#LiveDJ'],
    sound: 'Zuri — Maboneng Dubplate',
    soundId: 'snd-maboneng',
    caption: 'Joburg Rooftop Amapiano Log-Drum Set — Live 114 BPM groove from Maboneng. Full set dropping tonight!',
    likes: 15200,
    shares: 3420,
    commentsCount: 2,
    saves: 940,
    reposts: 418,
    views: 48200,
    watchTimeScore: 94,
  },
  {
    id: 'v2',
    authorUid: 'creator-nbo',
    authorName: 'Kairo Sessions',
    handle: '@dj_kairo_nbo',
    category: 'Entertainment',
    hashtags: ['#NairobiNights', '#AfroNeonVibes2026', '#VybeConnect'],
    sound: 'Nairobi Midnight (Afro-Synth) — Zuri',
    soundId: 'snd-nbo-midnight',
    caption: 'Nairobi Rooftop Sessions overlooking the city skyline — capturing live Afro-house & creator collabs.',
    likes: 42800,
    shares: 1420,
    commentsCount: 1,
    saves: 2150,
    reposts: 265,
    views: 91400,
    watchTimeScore: 91,
  },
  {
    id: 'v3',
    authorUid: 'creator-tobi',
    authorName: 'Tobi Waves',
    handle: '@tobiwaves',
    category: 'Technology',
    hashtags: ['#MusicProducer', '#CreatorEconomy', '#AfroSynth'],
    sound: 'Cyberpunk Hustle — Tobi Waves',
    soundId: 'snd-percussion',
    caption: 'POV: You turned your bedroom studio into a late-night Afro-synth hit factory. Drop a rocket if you want the stems!',
    likes: 19450,
    shares: 890,
    commentsCount: 1,
    saves: 1120,
    reposts: 192,
    views: 64100,
    watchTimeScore: 87,
  },
  {
    id: 'v4',
    authorUid: 'creator-mila',
    authorName: 'Mila Solaire',
    handle: '@milasolaire',
    category: 'Art',
    hashtags: ['#DigitalArt', '#Creativity', '#AfricanCreators'],
    sound: 'Neon Pulse Beat — DJ Kairo',
    soundId: 'snd-kizomba',
    caption: '30-second digital portrait speedpaint in my studio — blending contemporary African motifs with warm editorial lighting.',
    likes: 64100,
    shares: 3100,
    commentsCount: 1,
    saves: 4300,
    reposts: 610,
    views: 118500,
    watchTimeScore: 96,
  },
];
