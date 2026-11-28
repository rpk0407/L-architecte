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

  // Combien de choses tiennent dans une assiette avant qu'on vous invite à en prendre une autre.
  assiettePleine: 6,

  // Les comptoirs montrés sur la table tournante : seulement ceux dont on a une vraie photo d'assiette.
  // Plats visibles sur les photos [PHOTO] ou cités par les clients ; liste réelle [À CONFIRMER].
  stands: [
    {
      id: "grill", enseigne: "Le grill", titre: "Le grill",
      phrase: "La braise ne s’éteint pas du service. Vous choisissez, on saisit, c’est servi brûlant sur l’assiette au nom de la maison.",
      plats: ["Brochette de poulet mariné", "Kebab épicé à la braise", "Poulet aux herbes"],
      note: "Saisi à la commande. Comptez quelques minutes.",
      photo: "img/assiette-grill.jpg", entiere: true,
      alt: "Assiette de brochettes grillées, au nom de la maison",
    },
    {
      id: "orient", enseigne: "L’Orient", titre: "L’Orient",
      phrase: "Le comptoir frais. Celui qui laisse de la place pour la suite.",
      plats: ["Houmous", "Taboulé au persil", "Pois chiches en salade", "Beignets d’aubergine"],
      note: "",
      photo: "img/assiette-orient.jpg", entiere: true,
      alt: "Assiette de taboulé, houmous et pois chiches",
    },
    {
      id: "four", enseigne: "Le four", titre: "Le four",
      phrase: "Un four en terre, une pâte plaquée à la main. Le pain en sort gonflé, taché de brun, trop chaud pour être tenu.",
      plats: ["Pain naan nature", "Naan au fromage"],
      note: "Cuit à la commande. Un pain par convive est compris.",
      photo: "img/assiette-four.jpg",
      alt: "Pains tout juste sortis du four",
    },
    {
      id: "asie", enseigne: "L’Asie", titre: "L’Asie",
      phrase: "Des nouilles sautées, des crevettes, des légumes encore croquants.",
      plats: ["Nouilles sautées aux crevettes", "Légumes sautés au wok", "Nems"],
      note: "",
      photo: "img/assiette-asie.jpg",
      alt: "Nouilles sautées aux crevettes",
    },
    {
      id: "croustillant", enseigne: "Le croustillant", titre: "Le croustillant",
      phrase: "Tout ce qui craque sous la dent, à tremper dans les trois sauces de la maison.",
      plats: ["Beignets de légumes", "Oignons frits", "Samoussas", "Falafels"],
      note: "",
      photo: "img/assiette-croustillant.jpg",
      alt: "Beignets, oignons frits et nems",
    },
    {
      id: "douceurs", enseigne: "Les douceurs", titre: "Les douceurs",
      phrase: "Une fontaine de chocolat pour finir. Au bar, les fruits frais passent au pilon.",
      plats: ["Fontaine de chocolat", "Glace à l’italienne", "Cocktail de fruits frais"],
      note: "Les boissons sont en supplément.",
      photo: "img/assiette-douceurs.jpg",
      alt: "Cocktail de fruits frais, fraise, citron vert et menthe",
    },
  ],

  // Avis Google relevés via un agrégateur : à revérifier sur la fiche Google avant publication. [À CONFIRMER]
  avis: [
    { texte: "Naan maison, dans le four traditionnel, plats de qualités, produits frais !", date: "mars 2026" },
    { texte: "Le cheese naan très bon, les entrées au top, les grillades parfaite.", date: "mai 2025" },
    { texte: "Le buffet est toujours bien garni et réapprovisionné.", date: "décembre 2025" },
    { texte: "Large choix pour adultes et enfants.", date: "septembre 2024" },
  ],
};
