export interface OptionItem {
  id: string;
  label: string;
  promptTag: string;
  defaultBpm?: number;
}

export const PRIMARY_GENRES: OptionItem[] = [
  { id: "indie-folk", label: "Indie Folk", promptTag: "indie folk", defaultBpm: 96 },
  { id: "pop", label: "Pop", promptTag: "modern melodic pop", defaultBpm: 114 },
  { id: "rock", label: "Classic & Alt Rock", promptTag: "alternative rock band", defaultBpm: 122 },
  { id: "rnb-soul", label: "R&B / Soul", promptTag: "warm neo-soul R&B", defaultBpm: 88 },
  { id: "country", label: "Country", promptTag: "modern storytelling country", defaultBpm: 98 },
  { id: "jazz-blues", label: "Jazz & Blues", promptTag: "smoky bluesy jazz", defaultBpm: 84 },
  { id: "hiphop", label: "Hip-Hop / Rap", promptTag: "melodic boom-bap hip-hop", defaultBpm: 92 },
  { id: "synthwave", label: "Synthwave / Electro", promptTag: "80s analog synthwave", defaultBpm: 118 },
  { id: "acoustic", label: "Acoustic Unplugged", promptTag: "intimate acoustic singer-songwriter", defaultBpm: 90 },
  { id: "cinematic", label: "Cinematic / Film Score", promptTag: "sweeping cinematic orchestral", defaultBpm: 78 },
  { id: "reggae", label: "Reggae / Dub", promptTag: "warm laid-back roots reggae", defaultBpm: 76 },
  { id: "funk", label: "Funk / Disco", promptTag: "tight groovy funk disco", defaultBpm: 116 },
  { id: "breathwork", label: "9D Breathwork & Ambient", promptTag: "hypnotic meditative ambient soundscape", defaultBpm: 68 },
];

export const STYLE_BLENDS: OptionItem[] = [
  { id: "none", label: "Pure Genre", promptTag: "" },
  { id: "soul-gospel", label: "+ Soul & Gospel Lift", promptTag: "gospel-tinged chord progression" },
  { id: "acoustic-folk", label: "+ Acoustic Folk Feel", promptTag: "acoustic folk warmth" },
  { id: "analog-70s", label: "+ 70s Analog Tape", promptTag: "1970s vintage analog vibe" },
  { id: "retro-80s", label: "+ 80s Retro Chorus", promptTag: "shimmering 80s chorus atmosphere" },
  { id: "lofi-chill", label: "+ Warm Lo-Fi Texture", promptTag: "warm vinyl lo-fi texture" },
  { id: "orchestral", label: "+ Sweeping Strings", promptTag: "lush orchestral strings swell" },
  { id: "latin-groove", label: "+ Latin Percussion", promptTag: "syncopated latin percussion groove" },
  { id: "ambient-drone", label: "+ Deep Meditative Drone", promptTag: "expansive harmonic drone, gentle breathing space" },
];

export const MOOD_OPTIONS: OptionItem[] = [
  { id: "warm", label: "Warm & Nostalgic", promptTag: "warm nostalgic feeling" },
  { id: "uplifting", label: "Upbeat & Feel-Good", promptTag: "uplifting joyful energy" },
  { id: "bittersweet", label: "Heartfelt & Bittersweet", promptTag: "bittersweet emotional depth" },
  { id: "moody", label: "Moody & Atmospheric", promptTag: "moody nocturnal atmosphere" },
  { id: "intimate", label: "Intimate & Quiet", promptTag: "intimate late-night feel" },
  { id: "anthemic", label: "Anthemic & Driving", promptTag: "anthemic soaring energy" },
  { id: "groovy", label: "Smooth & Groovy", promptTag: "relaxed pocket groove" },
];

export const INSTRUMENT_OPTIONS: OptionItem[] = [
  { id: "acoustic-guitar", label: "Acoustic Guitar", promptTag: "fingerpicked and strummed acoustic guitar" },
  { id: "electric-guitar", label: "Electric Guitar", promptTag: "expressive warm electric guitar" },
  { id: "piano", label: "Grand Piano", promptTag: "rich acoustic grand piano" },
  { id: "rhodes", label: "Rhodes / Keys", promptTag: "warm Rhodes electric piano" },
  { id: "live-drums", label: "Live Drums", promptTag: "tight live brushed and acoustic drums" },
  { id: "punchy-beats", label: "808 / Modern Beats", promptTag: "punchy deep kick and crisp snare" },
  { id: "upright-bass", label: "Warm Bass", promptTag: "deep melodic electric and upright bass" },
  { id: "strings", label: "Strings & Cello", promptTag: "expressive violin and cello strings" },
  { id: "brass-sax", label: "Sax & Brass", promptTag: "warm soulful saxophone and horns" },
  { id: "synth-pads", label: "Analog Synths", promptTag: "lush warm analog synthesizer pads" },
  { id: "singing-bowls", label: "Crystal & Singing Bowls", promptTag: "resonant Tibetan singing bowls and warm crystal chimes" },
  { id: "harmonica", label: "Harmonica", promptTag: "bluesy acoustic harmonica accents" },
  { id: "percussion", label: "Tambourine & Shakers", promptTag: "organic hand percussion and shakers" },
];

export const SINGER_VOICES: OptionItem[] = [
  {
    id: "warm-female",
    label: "Warm Female Lead",
    promptTag: "warm expressive female lead vocals",
  },
  {
    id: "bright-female",
    label: "Bright Pop Female",
    promptTag: "clear melodic female pop vocals",
  },
  {
    id: "soulful-alto",
    label: "Soulful Female Alto",
    promptTag: "rich soulful female alto vocals with emotional depth",
  },
  {
    id: "warm-male",
    label: "Warm Male Lead",
    promptTag: "warm natural male baritone-tenor lead vocals",
  },
  {
    id: "gritty-male",
    label: "Gritty Rock Male",
    promptTag: "raspy emotive male rock vocals",
  },
  {
    id: "smooth-tenor",
    label: "Smooth R&B Tenor",
    promptTag: "silky smooth male tenor vocals with gentle falsetto",
  },
  {
    id: "duet",
    label: "Male & Female Duet",
    promptTag: "male and female duet harmony vocals",
  },
  {
    id: "choir-harmonies",
    label: "Lead + Choir Harmonies",
    promptTag: "expressive lead singer backed by lush multi-part harmonies",
  },
];

export const VOCAL_DELIVERIES: OptionItem[] = [
  {
    id: "natural-intimate",
    label: "Natural & Human (Close Mic)",
    promptTag: "natural human breath phrasing, close-mic intimacy, organic pitch",
  },
  {
    id: "emotional",
    label: "Emotional & Expressive",
    promptTag: "heartfelt dynamic vocal delivery, natural vibrato",
  },
  {
    id: "live-room",
    label: "Raw Live Take",
    promptTag: "authentic live single-take vocal energy",
  },
  {
    id: "layered-chorus",
    label: "Layered Chorus Harmonies",
    promptTag: "intimate verses expanding to rich double-tracked chorus harmonies",
  },
];

export const PRODUCTION_FEELS: OptionItem[] = [
  {
    id: "live-studio",
    label: "Live Band Studio Room",
    promptTag: "live studio room acoustics, natural band interplay, human timing",
  },
  {
    id: "analog-tape",
    label: "Warm Analog Tape",
    promptTag: "vintage analog console mix, warm tape saturation, organic dynamics",
  },
  {
    id: "unplugged",
    label: "Acoustic Organic",
    promptTag: "pure organic room resonance, crisp acoustic detail",
  },
  {
    id: "modern-hifi",
    label: "Modern Studio Master",
    promptTag: "wide stereo production, clear balanced studio mix",
  },
];

export const ARRANGEMENT_ARCS: OptionItem[] = [
  {
    id: "balanced",
    label: "Steady Groove",
    promptTag: "cohesive steady groove",
  },
  {
    id: "dynamic-build",
    label: "Quiet Verse → Big Chorus",
    promptTag: "dynamic arrangement starting sparse and building to an anthemic full-band chorus",
  },
  {
    id: "solo-break",
    label: "With Instrument Solo",
    promptTag: "dynamic arrangement with an expressive instrumental solo break",
  },
];

export function buildCraftedPrompt(opts: {
  genreId: string;
  blendId: string;
  moodId: string;
  instrumentIds: string[];
  instrumental: boolean;
  singerVoiceId: string;
  vocalDeliveryId: string;
  productionFeelId: string;
  arrangementId: string;
}): string {
  const parts: string[] = [];

  const genre = PRIMARY_GENRES.find((g) => g.id === opts.genreId);
  if (genre?.promptTag) parts.push(genre.promptTag);

  const blend = STYLE_BLENDS.find((b) => b.id === opts.blendId);
  if (blend?.promptTag) parts.push(blend.promptTag);

  const mood = MOOD_OPTIONS.find((m) => m.id === opts.moodId);
  if (mood?.promptTag) parts.push(mood.promptTag);

  const instruments = INSTRUMENT_OPTIONS.filter((i) => opts.instrumentIds.includes(i.id)).map(
    (i) => i.promptTag
  );
  if (instruments.length > 0) parts.push(...instruments);

  if (!opts.instrumental) {
    const voice = SINGER_VOICES.find((v) => v.id === opts.singerVoiceId);
    if (voice?.promptTag) parts.push(voice.promptTag);

    const delivery = VOCAL_DELIVERIES.find((d) => d.id === opts.vocalDeliveryId);
    if (delivery?.promptTag) parts.push(delivery.promptTag);
  } else {
    parts.push("pure instrumental arrangement, no vocals");
  }

  const production = PRODUCTION_FEELS.find((p) => p.id === opts.productionFeelId);
  if (production?.promptTag) parts.push(production.promptTag);

  const arrangement = ARRANGEMENT_ARCS.find((a) => a.id === opts.arrangementId);
  if (arrangement?.promptTag) parts.push(arrangement.promptTag);

  return parts.join(", ");
}
