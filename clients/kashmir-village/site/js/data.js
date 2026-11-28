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

  // La table tournante : une assiette par comptoir, toutes photographiées par la maison [PHOTO].
  // Noms des plats d'après les photos ou les avis ; liste réelle [À CONFIRMER].
  stands: [
    { id: "feu", enseigne: "Le grill", phrase: "Saisi à la braise, à la demande, et servi brûlant.",
      plats: ["Brochette rouge", "Brochette jaune", "Kebab à la braise"], photo: "img/plat-brochettes.webp" },
    { id: "sauces", enseigne: "Les plats en sauce", phrase: "Mijotés, gardés bien chauds. On se sert à la louche.",
      plats: ["Poulet, sauce orangée", "Poulet aux poivrons", "Curry doux", "Boulettes en sauce"], photo: "img/plat-sauce.webp" },
    { id: "four", enseigne: "Le four", phrase: "Le pain sort gonflé du four, taché de brun. Un par convive.",
      plats: ["Pain nature", "Pain au fromage"], photo: "img/plat-pain.webp" },
    { id: "froid", enseigne: "Le frais", phrase: "Makis, salades, entrées fraîches : de quoi commencer léger.",
      plats: ["Makis", "Californias", "Houmous", "Taboulé au persil"], photo: "img/plat-makis.webp" },
    { id: "wok", enseigne: "Le wok", phrase: "Crevettes, nouilles et légumes sautés, côte à côte sur le buffet.",
      plats: ["Crevettes sautées", "Nouilles sautées", "Légumes sautés", "Nems"], photo: "img/plat-wok.webp" },
    { id: "douceurs", enseigne: "Les desserts", phrase: "Une fontaine de chocolat, de la glace à l’italienne, des gâteaux.",
      plats: ["Fontaine de chocolat", "Glace à l’italienne", "Petits gâteaux"], photo: "img/plat-dessert.webp" },
    { id: "bar", enseigne: "Le bar", phrase: "Des cocktails de fruits frais, préparés au bar. Les boissons sont en supplément.",
      plats: ["Cocktail de fruits frais"], photo: "img/plat-cocktail.webp" },
  ],

  // Google, d'après un agrégateur consulté le 28/11/2026 : 2 825 avis, dont 1 387 à cinq étoiles (moyenne 3,8).
  // À revérifier sur la fiche Google avant publication. [À CONFIRMER]
  google: { avis: 2825, cinqEtoiles: 1387 },

  // Avis Google relevés via un agrégateur : à revérifier sur la fiche Google avant publication. [À CONFIRMER]
  avis: [
    { texte: "Naan maison, dans le four traditionnel, plats de qualités, produits frais !", date: "mars 2026" },
    { texte: "Le cheese naan très bon, les entrées au top, les grillades parfaite.", date: "mai 2025" },
    { texte: "Le buffet est toujours bien garni et réapprovisionné.", date: "décembre 2025" },
    { texte: "Large choix pour adultes et enfants.", date: "septembre 2024" },
  ],
};
