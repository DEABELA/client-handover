// The few words the scripts add themselves, on pages and in videos. For a language that isn't here, or to change one,
// put the same names in handover.json: "words": {"done": "..."}, or "words": {"sv": {"done": "..."}} for one language of several.

const WORDS = {
  en: { by: 'A short guide from', done: "That's it.", from: 'Handover by', made: 'Made with', voice: 'The voice in this video is computer-generated.', watch: 'Watch the video',
    pictures: 'See the steps as pictures', confirm: 'To confirm', title: '{name} handover', about: 'Everything you need to look after {site}.', language: 'Language' },
  es: { by: 'Una guía breve de', done: 'Eso es todo.', from: 'Entrega de', made: 'Hecho con', voice: 'La voz de este vídeo está generada por ordenador.', watch: 'Ver el vídeo',
    pictures: 'Ver los pasos en imágenes', confirm: 'Por confirmar', title: 'Guía de {name}', about: 'Todo lo que necesitas para cuidar de {site}.', language: 'Idioma' },
  fr: { by: 'Un petit guide de', done: "C'est tout.", from: 'Livré par', made: 'Fait avec', voice: 'La voix de cette vidéo est générée par ordinateur.', watch: 'Voir la vidéo',
    pictures: 'Voir les étapes en images', confirm: 'À confirmer', title: 'Guide de {name}', about: "Tout ce qu'il faut pour s'occuper de {site}.", language: 'Langue' },
  de: { by: 'Eine kurze Anleitung von', done: 'Das war’s.', from: 'Übergeben von', made: 'Erstellt mit', voice: 'Die Stimme in diesem Video ist computergeneriert.', watch: 'Video ansehen',
    pictures: 'Schritte als Bilder ansehen', confirm: 'Noch zu klären', title: 'Anleitung für {name}', about: 'Alles, was Sie brauchen, um {site} zu pflegen.', language: 'Sprache' },
  it: { by: 'Una breve guida di', done: 'È tutto.', from: 'Consegnato da', made: 'Fatto con', voice: 'La voce di questo video è generata dal computer.', watch: 'Guarda il video',
    pictures: 'Vedi i passaggi in immagini', confirm: 'Da confermare', title: 'Guida di {name}', about: 'Tutto quello che serve per gestire {site}.', language: 'Lingua' },
  pt: { by: 'Um guia rápido de', done: 'É só isso.', from: 'Entregue por', made: 'Feito com', voice: 'A voz deste vídeo é gerada por computador.', watch: 'Ver o vídeo',
    pictures: 'Ver os passos em imagens', confirm: 'A confirmar', title: 'Guia de {name}', about: 'Tudo o que você precisa para cuidar de {site}.', language: 'Idioma' },
  nl: { by: 'Een korte uitleg van', done: 'Dat was het.', from: 'Opgeleverd door', made: 'Gemaakt met', voice: 'De stem in deze video is door een computer gemaakt.', watch: 'Bekijk de video',
    pictures: 'Bekijk de stappen als foto’s', confirm: 'Nog te bevestigen', title: 'Handleiding voor {name}', about: 'Alles wat u nodig hebt om {site} bij te houden.', language: 'Taal' },
  // Written by a computer. A correction from someone who speaks Amharic is very welcome.
  am: { by: 'አጭር መመሪያ ከ', done: 'ይኸው ነው።', from: 'ያስረከበው', made: 'የተሠራው በ', voice: 'በዚህ ቪዲዮ ውስጥ ያለው ድምፅ በኮምፒውተር የተሠራ ነው።', watch: 'ቪዲዮውን ይመልከቱ',
    pictures: 'ደረጃዎቹን በሥዕል ይመልከቱ', confirm: 'ገና የሚረጋገጥ', title: 'የ{name} መመሪያ', about: '{site}ን ለመንከባከብ የሚያስፈልግዎ ሁሉ።', language: 'ቋንቋ' },
  pl: { by: 'Krótki poradnik od', done: 'To wszystko.', from: 'Przekazane przez', made: 'Zrobione z', voice: 'Głos w tym filmie jest wygenerowany komputerowo.', watch: 'Obejrzyj film',
    pictures: 'Zobacz kroki na zdjęciach', confirm: 'Do potwierdzenia', title: 'Poradnik: {name}', about: 'Wszystko, czego potrzebujesz, by zadbać o {site}.', language: 'Język' },
};

const base = (code) => String(code || 'en').toLowerCase().split('-')[0];

export function wordsIn(code, info = {}) {
  const own = info.words || {};
  const plain = Object.fromEntries(Object.entries(own).filter(([, v]) => typeof v === 'string'));
  const main = base(code) === base(info.language);
  return { ...WORDS.en, ...WORDS[base(code)], ...(main ? { ...info.video_words, ...plain } : {}), ...own[code] };
}

/** "es" => "Español" */
export function languageName(code) {
  try {
    const name = new Intl.DisplayNames([code], { type: 'language' }).of(code);
    return name.charAt(0).toLocaleUpperCase(code) + name.slice(1);
  } catch {
    return code;
  }
}
/** "es" => "Spanish" */
export const englishName = (code) => { try { return new Intl.DisplayNames(['en'], { type: 'language' }).of(code); } catch { return code; } };
export const isRtl = (code) => ['ar', 'he', 'fa', 'ur'].includes(base(code));
