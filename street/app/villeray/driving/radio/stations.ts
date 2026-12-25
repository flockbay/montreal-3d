export type Station = {
  id: string;
  name: string;
  frequency: number;
  band: "FM" | "AM";
  /** What it plays, in a few words. */
  kind: string;
  lang: "fr" | "en";
  /** The public streams of the broadcaster, the best one first. */
  streams: string[];
  /** How loud it was when measured, in LUFS. */
  loudness: number;
  /** Under what name its songs are told. */
  mount?: string;
};
const triton = (mount: string) =>
  `https://playerservices.streamtheworld.com/api/livestream-redirect/${mount}`;

/** Radio stations of Montréal in the order of the dial. */
export const stations: Station[] = [
  {
    id: "cism",
    name: "CISM",
    frequency: 89.3,
    band: "FM",
    kind: "Campus radio, Université de Montréal",
    lang: "fr",
    streams: ["https://stream.cism893.ca/"],
    loudness: -6.8,
  },
  {
    id: "kic",
    name: "KIC Country",
    frequency: 89.9,
    band: "FM",
    kind: "Country",
    lang: "en",
    streams: ["https://ckkikicc.radioca.st/;"],
    loudness: -24.6,
  },
  {
    id: "ckut",
    name: "CKUT",
    frequency: 90.3,
    band: "FM",
    kind: "Campus radio, McGill",
    lang: "en",
    streams: [
      "https://delray.ckut.ca:8001/903fm-192-stereo",
      "https://ckut.out.airtime.pro/ckut_a",
    ],
    loudness: -17.1,
  },
  {
    id: "vm",
    name: "Radio VM",
    frequency: 91.3,
    band: "FM",
    kind: "Classical, talk and faith",
    lang: "fr",
    streams: ["https://s5.radio.co/sec326ff8a/listen"],
    loudness: -8.3,
  },
  {
    id: "bpm",
    name: "BPM Sports",
    frequency: 91.9,
    band: "FM",
    kind: "Sports talk",
    lang: "fr",
    streams: [triton("CKLXFMAAC.aac"), triton("CKLXFM.mp3")],
    loudness: -15.5,
  },
  {
    id: "beat",
    name: "The Beat",
    frequency: 92.5,
    band: "FM",
    kind: "Hits",
    lang: "en",
    streams: [triton("CKBEFMAAC.aac"), triton("CKBEFM.mp3")],
    loudness: -14,
    mount: "CKBEFMAAC",
  },
  {
    id: "ckoi",
    name: "CKOI",
    frequency: 96.9,
    band: "FM",
    kind: "Hits",
    lang: "fr",
    streams: [triton("CKOIFMAAC.aac"), triton("CKOIFM.mp3")],
    loudness: -12.2,
    mount: "CKOIFMAAC",
  },
  {
    id: "985",
    name: "98.5 Montréal",
    frequency: 98.5,
    band: "FM",
    kind: "News and talk",
    lang: "fr",
    streams: [triton("CHMPFMAAC.aac"), triton("CHMPFM.mp3")],
    loudness: -11.3,
    mount: "CHMPFMAAC",
  },
  {
    id: "995",
    name: "99.5 MTL",
    frequency: 99.5,
    band: "FM",
    kind: "Talk by day, rock by night",
    lang: "fr",
    streams: [
      "https://stream-cjpx-rr01.leclerccom.com/cjpx.aac",
      "https://stream-cjpx-rr01.leclerccom.com/cjpx.mp3",
    ],
    loudness: -14.6,
  },
  {
    id: "ckvl",
    name: "CKVL",
    frequency: 100.1,
    band: "FM",
    kind: "Community radio, LaSalle",
    lang: "fr",
    streams: ["https://arcq.streamb.live/SB00260"],
    loudness: -23.8,
  },
  {
    id: "cibl",
    name: "CIBL",
    frequency: 101.5,
    band: "FM",
    kind: "Community radio",
    lang: "fr",
    streams: ["https://stream2.statsradio.com/8106/stream"],
    loudness: -19.3,
  },
  {
    id: "k103",
    name: "K103",
    frequency: 103.7,
    band: "FM",
    kind: "Community radio, Kahnawà:ke",
    lang: "en",
    streams: [
      "https://stream2.statsradio.com/8092/stream",
      "https://stream.statsradio.com:8092/stream",
    ],
    loudness: -14.5,
  },
  {
    id: "mike",
    name: "Mike FM",
    frequency: 105.1,
    band: "FM",
    kind: "Radio of many languages",
    lang: "en",
    streams: ["https://stream2.statsradio.com/8020/stream"],
    loudness: -14,
  },
  {
    id: "rythme",
    name: "Rythme",
    frequency: 105.7,
    band: "FM",
    kind: "Soft hits",
    lang: "fr",
    streams: [triton("CFGLFMAAC.aac"), triton("CFGLFM.mp3")],
    loudness: -12.2,
    mount: "CFGLFMAAC",
  },
  {
    id: "ckac",
    name: "Radio Circulation",
    frequency: 730,
    band: "AM",
    kind: "Traffic, all day long",
    lang: "fr",
    streams: [triton("CKACAMAAC.aac"), triton("CKACAM.mp3")],
    loudness: -14.5,
  },
  {
    id: "cpam",
    name: "CPAM",
    frequency: 1410,
    band: "AM",
    kind: "Haitian and Caribbean Montréal",
    lang: "fr",
    streams: ["https://centova.radioservers.biz/proxy/groupem2/stream"],
    loudness: -16.6,
  },
  {
    id: "cjlo",
    name: "CJLO",
    frequency: 1690,
    band: "AM",
    kind: "Campus radio, Concordia",
    lang: "en",
    streams: ["https://cjlo.radioca.st/stream"],
    loudness: -13.1,
  },
];
export const frequencyOf = ({ frequency, band }: Station) =>
  `${band === "FM" ? frequency.toFixed(1) : frequency} ${band}`;
/** The volume from 0 to 1 that brings a station to the loudness of the others. */
export const levelOf = ({ loudness }: Pick<Station, "loudness">) =>
  Math.min(1, 10 ** ((-19 - loudness) / 20));
