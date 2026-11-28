/*
 * Kashmir Village — toutes les informations du site, au même endroit.
 * Le reste du code ne contient aucun prix, horaire ni plat en dur.
 *
 * [OFFICIEL]    lu sur kashmirvillagemarseille.fr le 28/11/2026
 * [PHOTO]       visible sur les photos de la salle et des assiettes
 * [À CONFIRMER] à valider avec le restaurant avant toute mise en ligne
 */
window.KV = {
  nom: "Kashmir Village",
  adresse: { rue: "252 route des Trois Lucs à la Valentine", cp: "13011", ville: "Marseille" }, // [OFFICIEL]
  tel: "04 91 91 34 17", // [OFFICIEL]
  telHref: "tel:+33491913417",
  maps: "https://maps.app.goo.gl/EXqF7v6ve6XKN3Y3A",
  instagram: "https://www.instagram.com/kashmir.village/", // [OFFICIEL]
  facebook: "https://www.facebook.com/kashmirvillage/", // [OFFICIEL]

  // "demo" : rien n'est envoyé au restaurant. "zenchef" : la dernière étape ouvre le module de réservation du restaurant.
  reservation: { mode: "demo", zenchefRid: 364187, maxEnLigne: 20 }, // rid et limite de 20 : [OFFICIEL]

  // Tous les jours, deux services. [OFFICIEL] — heures de première et dernière table : [À CONFIRMER]
  services: {
    midi: { nom: "Midi", ouvre: "11:45", ferme: "15:00", premiereTable: "11:45", derniereTable: "14:15" },
    soir: { nom: "Soir", ouvre: "18:30", ferme: "23:00", premiereTable: "18:30", derniereTable: "22:00" },
  },

  // [À CONFIRMER] Seule grille complète trouvée : une publication de juillet 2024.
  tarifs: {
    semaine: { midi: 16.9, soir: 23.9 },
    weekend: { midi: 20.9, soir: 25.9 },
    enfant: 12.9,
    joursWeekend: [6, 0], // samedi, dimanche. Vendredi soir et jours fériés : [À CONFIRMER]
  },

  // Combien de choses tiennent dans une assiette avant qu'on vous invite à refaire un tour.
  assiettePleine: 6,

  // Le Feu : ce qui se demande, et la vraie photo où on le voit. Noms donnés d'après la couleur visible
  // sur les photos de la maison [PHOTO] ; les noms que l'équipe emploie en salle priment. [À CONFIRMER]
  feu: [
    { id: "rouge", nom: "La rouge", detail: "Poulet, marinade rouge.", photo: "img/rouge.webp", l: 876, h: 701,
      alt: "Des brochettes de poulet rouge et jaune sur l’assiette au nom de la maison, vues du dessus" },
    { id: "jaune", nom: "La jaune", detail: "Poulet, marinade jaune.", photo: "img/jaune.webp", l: 1220, h: 1015,
      alt: "Deux mains séparent un morceau de poulet jaune de sa pique, au-dessus de l’assiette" },
    { id: "kebab", nom: "Le kebab", detail: "Haché, moulé sur la pique.", photo: "img/feu.webp", l: 1219, h: 1015,
      alt: "Une main pose sur le passe une assiette de brochettes et de kebabs, le gril derrière elle" },
  ],
  pain: "Pain du Four",

  // Les Étals, rangés par l'outil qu'on y trouve, pas par pays. Plats visibles sur les photos [PHOTO]
  // ou cités par les clients ; liste réelle [À CONFIRMER].
  etals: [
    { outil: "À la louche", plats: ["Poulet aux poivrons", "Poulet, sauce orangée", "Curry doux", "Boulettes en sauce"] },
    { outil: "À la pince", plats: ["Makis", "Californias", "Samoussas", "Nems", "Beignets de légumes"] },
    { outil: "À la cuillère", plats: ["Houmous", "Taboulé au persil", "Pois chiches en salade"] },
  ],

  // Avis Google relevés via un agrégateur : à revérifier sur la fiche Google avant publication. [À CONFIRMER]
  avis: [
    { texte: "Naan maison, dans le four traditionnel, plats de qualités, produits frais !", date: "mars 2026" },
    { texte: "Le cheese naan très bon, les entrées au top, les grillades parfaite.", date: "mai 2025" },
    { texte: "Le buffet est toujours bien garni et réapprovisionné.", date: "décembre 2025" },
    { texte: "Large choix pour adultes et enfants.", date: "septembre 2024" },
  ],
};
