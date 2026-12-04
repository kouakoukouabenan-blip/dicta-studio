// Contenus de Dicta. Pour ajouter une dictée : copier un bloc et découper le texte
// en groupes de mots (comme le fait le professeur). La ponctuation est dictée automatiquement.
window.DICTEES = [
  // Chaque dictée : des phrases, chaque phrase découpée en groupes de 2 à 4 mots.
  // Règles du découpage : on ne sépare jamais un auxiliaire de son participe, un déterminant de son nom, ni une liaison.
  // « tableau » : les mots difficiles affichés avant la dictée, comme le professeur les écrit au tableau.
  // « audio » (facultatif) : fichiers de voix enregistrée ou générée, voir README.
  { id: 'marche', titre: "Le marché d'Adjamé", niveau: 'Facile', tableau: ['Adjamé', 'gbakas'], phrases: [
    ["Chaque samedi matin,", "ma grand-mère m'emmène", "au grand marché", "d'Adjamé."],
    ["Les étals débordent", "de mangues mûres,", "d'ignames", "et de piments rouges", "que les vendeuses", "ont soigneusement rangés", "dès l'aube."],
    ["Les cris", "des marchands,", "les klaxons", "des gbakas", "et les rires", "des enfants", "se mêlent", "dans une joyeuse cacophonie."],
    ["Ma grand-mère, elle,", "ne se laisse", "jamais impressionner :", "elle discute", "chaque prix", "avec une patience", "que j'admire."],
    ["« Un bon marché,", "me répète-t-elle,", "c'est celui", "où l'on repart", "content. »"]
  ]},
  { id: 'pluies', titre: 'La saison des pluies', niveau: 'Moyen', tableau: [], phrases: [
    ["Lorsque la saison", "des pluies arrive,", "le ciel s'assombrit", "en quelques minutes."],
    ["De lourds nuages gris", "s'amoncellent", "au-dessus du village", "et le vent", "fait plier", "les cocotiers."],
    ["Soudain,", "de grosses gouttes", "tambourinent", "sur les toits", "de tôle."],
    ["Les femmes se hâtent", "de rentrer le linge", "qu'elles avaient étendu", "le matin,", "tandis que les enfants,", "pieds nus,", "courent dans les flaques", "en poussant", "des cris de joie."],
    ["Quand l'orage", "s'est enfin calmé,", "la terre rouge", "exhale une odeur", "que chacun reconnaît."],
    ["Les paysans sourient :", "les récoltes", "seront bonnes", "cette année."]
  ]},
  { id: 'examen', titre: "Le jour de l'examen", niveau: 'BEPC', tableau: ['Aïcha'], phrases: [
    ["Le matin de l'examen,", "Aïcha s'est levée", "avant le chant du coq."],
    ["Elle a relu", "une dernière fois", "les règles", "qu'elle avait apprises", "pendant toute l'année :", "l'accord", "du participe passé,", "le pluriel", "des noms composés", "et les homophones", "qui l'avaient tant fait hésiter."],
    ["Arrivée devant la salle,", "elle a pris", "une grande inspiration."],
    ["Quand le professeur", "a commencé", "à dicter le texte,", "ses mains", "ne tremblaient plus."],
    ["Elle a écrit", "chaque mot", "avec soin,", "sans se précipiter,", "puis elle s'est relue", "trois fois."],
    ["Ce jour-là,", "elle a compris", "que ses efforts", "n'avaient pas été vains."]
  ]}
];
// Compatibilité : la liste de tous les groupes, dans l'ordre.
window.DICTEES.forEach(d => { d.segs = d.phrases.flat(); });

// Les règles sont dans le dossier regles/ (un fichier par catégorie).
window.CATEGORIES = [
  { id: 'orthographe', titre: 'Orthographe', desc: "Les sons, les lettres muettes, les accents, le pluriel et le féminin." },
  { id: 'homophones', titre: 'Homophones', desc: "Les mots qui se prononcent pareil mais ne s'écrivent pas pareil." },
  { id: 'accords', titre: 'Accords', desc: "Qui commande à qui : sujet et verbe, nom et adjectif, participes passés." },
  { id: 'conjugaison', titre: 'Conjugaison', desc: "Les terminaisons des verbes à tous les temps." },
  { id: 'ponctuation', titre: 'Ponctuation', desc: "Les points, la virgule, les guillemets et le dialogue." }
];

window.VOCAB_DEPART = [
  { w: 'étal', d: "Table où les marchands exposent leurs produits au marché.", e: "Les étals débordent de mangues." },
  { w: 'cacophonie', d: "Mélange de bruits désagréables qui ne vont pas ensemble.", e: "Une joyeuse cacophonie." },
  { w: 'gbaka', d: "Minibus de transport en commun, à Abidjan.", e: "Les klaxons des gbakas." },
  { w: "s'amonceler", d: "S'entasser, s'accumuler.", e: "Les nuages s'amoncellent." },
  { w: 'tambouriner', d: "Frapper à petits coups répétés, comme sur un tambour.", e: "La pluie tambourine sur la tôle." },
  { w: 'exhaler', d: "Répandre (une odeur, un parfum).", e: "La terre exhale une odeur." },
  { w: 'se hâter', d: "Se dépêcher.", e: "Les femmes se hâtent." },
  { w: 'vain', d: "Qui ne donne aucun résultat ; inutile.", e: "Ses efforts n'ont pas été vains." },
  { w: 'soigneusement', d: "Avec soin, avec beaucoup d'attention.", e: "Les fruits sont soigneusement rangés." }
];
