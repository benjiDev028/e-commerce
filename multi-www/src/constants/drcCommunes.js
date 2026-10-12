// Communes des principales villes de RDC — SUGGESTIONS pour le champ « Commune ».
// La saisie reste libre : territoires, secteurs et villes absentes de la liste
// sont acceptés tels quels. Google Places pré-remplit la commune quand il la
// connaît (Kinshasa, Mbuji-Mayi…) ; ailleurs (Lubumbashi, Goma…) il ne la donne pas.
export const DRC_COMMUNES = {
  kinshasa: [
    "Bandalungwa", "Barumbu", "Bumbu", "Gombe", "Kalamu", "Kasa-Vubu", "Kimbanseke", "Kinshasa",
    "Kintambo", "Kisenso", "Lemba", "Limete", "Lingwala", "Makala", "Maluku", "Masina", "Matete",
    "Mont-Ngafula", "Ndjili", "Ngaba", "Ngaliema", "Ngiri-Ngiri", "Nsele", "Selembao",
  ],
  lubumbashi: ["Annexe", "Kamalondo", "Kampemba", "Katuba", "Kenya", "Lubumbashi", "Rwashi"],
  "mbuji-mayi": ["Bipemba", "Dibindi", "Diulu", "Kanshi", "Muya"],
  kisangani: ["Kabondo", "Kisangani", "Lubunga", "Makiso", "Mangobo", "Tshopo"],
  goma: ["Goma", "Karisimbi"],
  bukavu: ["Bagira", "Ibanda", "Kadutu"],
  kananga: ["Kananga", "Katoka", "Lukonga", "Ndesha", "Nganza"],
  matadi: ["Matadi", "Mvuzi", "Nzanza"],
  kolwezi: ["Dilala", "Manika"],
  likasi: ["Kikula", "Likasi", "Panda", "Shituru"],
  boma: ["Kabondo", "Kalamu", "Nzadi"],
  mbandaka: ["Mbandaka", "Wangata"],
  kikwit: ["Kazamba", "Lukemi", "Lukolela", "Nzinda"],
  kindu: ["Alunguli", "Kasuku", "Mikelenge"],
  butembo: ["Bulengera", "Kimemi", "Mususa", "Vulamba"],
  beni: ["Beu", "Bungulu", "Mulekera", "Ruwenzori"],
  bunia: ["Mbunya", "Nyakasanza", "Shari"],
};

const key = (city) =>
  (city ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase().replace(/\s+/g, "-");

export const communesFor = (city) => DRC_COMMUNES[key(city)] ?? [];

// À Kinshasa, la commune est indispensable au livreur (ville de 24 communes)
export const isCommuneRequired = (city) => key(city) === "kinshasa";
