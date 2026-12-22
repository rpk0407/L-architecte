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

  // La dernière étape ouvre le module Zenchef du restaurant. « mode » et « zenchefRid » sont réécrits par outils-restaurants/configurer.mjs.
  reservation: { mode: "zenchef", zenchefRid: "364187", maxEnLigne: 20, parCreneau: 70 }, // 70 couverts par quart d'heure : réglage lu sur le module de réservation actuel // rid et limite de 20 : [OFFICIEL]

  // Tous les jours, deux services. [OFFICIEL] — heures de première et dernière table : [À CONFIRMER]
  services: {
    midi: { nom: "Midi", ouvre: "11:45", ferme: "15:00", premiereTable: "11:45", derniereTable: "14:15" },
    soir: { nom: "Soir", ouvre: "18:30", ferme: "23:00", premiereTable: "18:30", derniereTable: "22:00" },
  },

  // Services à part : ni prix ni total affichés, le visiteur est invité à appeler. Vide tant que le restaurant n'a rien confirmé.
  // Une entrée : { date: "AAAA-MM-JJ", service: "midi" ou "soir", titre: "…", texte: "…" }
  datesSpeciales: [],
  // Jours de fermeture ("AAAA-MM-JJ") : ils ne se réservent pas. Le restaurant ouvre tous les jours, la liste est vide.
  fermetures: [],

  // Tarifs adultes, relevés le 18/12/2026. Le site officiel du restaurant n'affiche aucun tarif courant
  // (sa « carte » est l'affiche du réveillon). Grille en vigueur d'après les publications qui citent le restaurant :
  // 18,90 € le midi dès septembre 2025 ; 18,90 / 25,90 € en décembre 2025 (collaboration commerciale) ;
  // grille complète 18,90 / 25,90 / 23,90 / 26,90 € en février, juin et décembre 2026.
  // L'ancienne grille (16,90 / 23,90 / 20,90 / 25,90 €, publiée par le restaurant en juillet 2024) n'a plus cours.
  // Jours : semaine = midi du lundi au vendredi, soir du lundi au jeudi ; week-end = midi samedi, dimanche et jours
  // fériés, soir du vendredi au dimanche, jours fériés et veilles (règle de juillet 2024, [À CONFIRMER]).
  // Tarif enfant et « 1 naan compris, hors boisson » : valeurs de juillet 2024, aucune source plus récente. [À CONFIRMER]
  tarifs: {
    semaine: { midi: 18.9, soir: 25.9 },
    weekend: { midi: 23.9, soir: 26.9 },
    enfant: 12.9,
    fortMidi: [6, 0],     // jours de la semaine au tarif week-end, le midi (0 = dimanche)
    fortSoir: [5, 6, 0],  // et le soir : dès le vendredi
    feries: true,         // les jours fériés au tarif week-end
    veilles: true,        // les veilles de jours fériés aussi, le soir
    // Vacances scolaires au tarif week-end : aucune source ne le dit, donc aucune période par défaut.
    // Le patron peut en ajouter depuis l'écran de l'équipe.
    vacances: [],
    naanSup: null,        // prix d'un naan supplémentaire : inconnu [À CONFIRMER]
  },

  // « grande » : la photo du comptoir lui-même, en fond de la scène quand son assiette est devant.
  // La table tournante : une assiette par comptoir, toutes photographiées par la maison [PHOTO]. « tag » : le mot collé sur l'assiette.
  // Noms des plats d'après les photos ou les avis ; liste réelle [À CONFIRMER].
  stands: [
    { id: "feu", tag: "Saisi minute", enseigne: "Le grill", phrase: "Saisi à la braise, à la demande, et servi brûlant.",
      plats: ["Brochette rouge", "Brochette jaune", "Kebab à la braise"], photo: "img/plat-brochettes.webp", grande: "img/kv/05-grill-main.jpg" },
    { id: "sauces", tag: "À la louche", enseigne: "Les plats en sauce", phrase: "Mijotés, gardés bien chauds. On se sert à la louche.",
      plats: ["Poulet, sauce orangée", "Poulet aux poivrons", "Curry doux", "Boulettes en sauce"], photo: "img/plat-sauce.webp", grande: "img/kv/16-buffet-louche.jpg" },
    { id: "four", tag: "1 naan compris", enseigne: "Le four", phrase: "Le pain sort gonflé du four, taché de brun. Un par convive.",
      plats: ["Pain nature", "Pain au fromage"], photo: "img/plat-naan.webp", grande: "img/kv/19-naan-dechire.jpg" },
    { id: "froid", tag: "Pour commencer léger", enseigne: "Le frais", phrase: "Makis, salades, entrées fraîches : de quoi commencer léger.",
      plats: ["Makis", "Californias", "Houmous", "Taboulé au persil"], photo: "img/plat-makis.webp", grande: "img/kv/09-comptoir-sushi.jpg" },
    { id: "wok", tag: "Au wok", enseigne: "Le wok", phrase: "Crevettes, nouilles et légumes sautés, côte à côte sur le buffet.",
      plats: ["Crevettes sautées", "Nouilles sautées", "Légumes sautés", "Nems"], photo: "img/plat-wok.webp", grande: "img/kv/21-buffet-crevettes.jpg" },
    { id: "douceurs", tag: "Pour finir", enseigne: "Les desserts", phrase: "Une fontaine de chocolat, de la glace à l’italienne, des gâteaux.",
      plats: ["Fontaine de chocolat", "Glace à l’italienne", "Petits gâteaux"], photo: "img/plat-dessert.webp", grande: "img/kv/15-fontaine.jpg" },
    { id: "bar", tag: "En supplément", enseigne: "Le bar", phrase: "Des cocktails de fruits frais, préparés au bar. Les boissons sont en supplément.",
      plats: ["Cocktail de fruits frais"], photo: "img/plat-cocktail.webp", grande: "img/kv/23-cocktails.jpg" },
  ],

  // Google, d'après un agrégateur consulté le 28/11/2026 : 2 825 avis, dont 1 387 à cinq étoiles (moyenne 3,8).
  // À revérifier sur la fiche Google avant publication. [À CONFIRMER]
  google: { avis: 2825, cinqEtoiles: 1387 },

  // Avis Google relevés via un agrégateur : à revérifier sur la fiche Google avant publication. [À CONFIRMER]
  // « theme » : la pastille qui mène à l’avis ; « mots » : ce qui est surligné dans la citation.
  avis: [
    { texte: "Naan maison, dans le four traditionnel, plats de qualités, produits frais !", date: "mars 2026", theme: "Le naan", mots: ["Naan maison", "four traditionnel"] },
    { texte: "Le cheese naan très bon, les entrées au top, les grillades parfaite.", date: "mai 2025", theme: "Les grillades", mots: ["cheese naan", "grillades"] },
    { texte: "Le buffet est toujours bien garni et réapprovisionné.", date: "décembre 2025", theme: "Le buffet", mots: ["bien garni"] },
    { texte: "Large choix pour adultes et enfants.", date: "septembre 2024", theme: "En famille", mots: ["adultes et enfants"] },
  ],
};
