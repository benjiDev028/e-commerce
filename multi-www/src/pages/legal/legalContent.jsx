import { CONTACT } from "../../constants/contact";

// Contenu des pages légales. Modèle à faire relire par un juriste avant la mise en production.
// Les mentions [À COMPLÉTER] sont des informations ou des choix à fournir par l'éditeur.

export const LEGAL_UPDATED = "21 novembre 2026";

const EDITOR = {
  name: "[À COMPLÉTER : nom et prénom de l'éditeur]",
  address: "[À COMPLÉTER : adresse postale]",
  email: CONTACT.general,
};

const HOST = "Contabo GmbH, Aschauer Straße 32a, 81549 Munich, Allemagne — contabo.com";

const LAW = "le Code du numérique de la République Démocratique du Congo (ordonnance-loi n° 23/010 du 13 mars 2023)";

export const LEGAL_PAGES = {
  "mentions-legales": {
    title: "Mentions légales",
    sections: [
      {
        title: "Éditeur du site",
        body: (
          <>
            <p>Zariha est édité par {EDITOR.name}, personne physique.</p>
            <p>Adresse : {EDITOR.address}</p>
            <p>Contact : {EDITOR.email}</p>
            <p>Directeur de la publication : {EDITOR.name}.</p>
          </>
        ),
      },
      {
        title: "Hébergement",
        body: <p>Le site et ses données sont hébergés par {HOST}.</p>,
      },
      {
        title: "Activité",
        body: (
          <p>
            Zariha est une place de marché en ligne : elle met en relation des clients avec des boutiques
            indépendantes établies en République Démocratique du Congo. Les produits sont vendus par les
            boutiques, qui en sont seules responsables ; Zariha n'est pas le vendeur.
          </p>
        ),
      },
      {
        title: "Propriété intellectuelle",
        body: (
          <p>
            Le nom Zariha, le logo et la présentation du site sont protégés. Les photos et descriptions des
            produits appartiennent aux boutiques qui les publient. Toute reproduction sans autorisation est interdite.
          </p>
        ),
      },
      {
        title: "Contact",
        id: "contact",
        body: (
          <>
            <p>Clients (commandes, données personnelles) : {CONTACT.support}.</p>
            <p>Réclamations et remboursements : {CONTACT.refunds}.</p>
            <p>Vendeurs (boutique, versements) : {CONTACT.sellers}.</p>
            <p>Partenaires et presse : {CONTACT.general}.</p>
            <p>Réponse sous 24 h, 7 jours sur 7.</p>
          </>
        ),
      },
    ],
  },

  "conditions-utilisation": {
    title: "Conditions générales d'utilisation",
    intro:
      "Ces conditions s'appliquent à toute personne qui utilise Zariha, avec ou sans compte. En passant commande ou en créant un compte, vous les acceptez.",
    sections: [
      {
        title: "1. Le rôle de Zariha",
        body: (
          <p>
            Zariha est une place de marché : chaque produit est vendu par une boutique indépendante. Le contrat de
            vente est conclu entre vous et la boutique. Zariha fournit la plateforme, encaisse les paiements en ligne
            pour le compte des boutiques et accompagne le règlement des litiges.
          </p>
        ),
      },
      {
        title: "2. Votre compte",
        body: (
          <>
            <p>
              Vous pouvez commander sans compte. Si vous en créez un, les informations fournies doivent être exactes
              et vous êtes responsable de la confidentialité de votre mot de passe.
            </p>
            <p>
              Zariha peut suspendre un compte en cas de fraude, d'abus, de faux avis ou de non-respect de ces conditions.
            </p>
          </>
        ),
      },
      {
        title: "3. Commandes et prix",
        body: (
          // Clauses « frais de service » (21/11/2026) : rédaction à faire valider par un juriste (droit RDC).
          <>
            <p>
              Les prix sont fixés par les boutiques et affichés toutes taxes comprises, dans la devise indiquée. La
              commande est confirmée par e-mail. Un panier contenant des produits de plusieurs boutiques donne lieu à
              une commande par boutique.
            </p>
            <p>
              <strong>Frais de service.</strong> Les prix affichés sur Zariha incluent des frais de service, qui
              couvrent le paiement sécurisé (prestataire MaishaPay) et le service de la plateforme Zariha. Aucun
              montant n'est ajouté au moment du paiement : le prix affiché est le prix payé. Le montant des frais
              inclus et leurs taux sont indiqués au panier et au récapitulatif avant la validation de la commande,
              puis sur la confirmation et la facture.
            </p>
            <p>
              Les taux des frais de service peuvent évoluer. Un changement ne s'applique qu'aux commandes passées
              après son entrée en vigueur ; une commande déjà passée garde les frais indiqués lors de sa validation,
              y compris lorsqu'elle est payée plus tard (paiement à la livraison). Si les prix ou les frais changent
              entre l'affichage du récapitulatif et la validation, la commande n'est pas passée et le nouveau total
              vous est présenté avant toute nouvelle validation.
            </p>
          </>
        ),
      },
      {
        title: "4. Paiement",
        body: (
          <>
            <p>
              Moyens acceptés : Mobile Money (M-Pesa, Airtel Money, Orange Money) et carte bancaire, via notre
              prestataire de paiement MaishaPay, ou paiement à la livraison lorsque la boutique le propose.
              Zariha ne conserve jamais les numéros de carte.
            </p>
            <p>
              Paiement à la livraison : un lien de paiement vous est envoyé ; il reste valable 7 jours.
              Un paiement en ligne n'est versé à la boutique qu'après la livraison de la commande.
            </p>
          </>
        ),
      },
      {
        title: "5. Livraison",
        body: (
          <p>
            La livraison est assurée par la boutique ou son livreur, à l'adresse indiquée lors de la commande. Les
            délais sont donnés à titre indicatif. Vous pouvez suivre votre commande depuis votre compte ou la page
            « Suivre une commande ».
          </p>
        ),
      },
      {
        title: "6. Problème avec une commande",
        body: (
          <>
            <p>
              Produit non reçu, abîmé ou non conforme : signalez-le à Zariha dans les
              7 jours suivant la livraison, avec des photos si possible. Nous contactons la
              boutique et, si la réclamation est fondée, le produit est échangé ou remboursé.
            </p>
            <p>Une commande payée et annulée avant expédition est remboursée.</p>
            <p>
              Un remboursement total porte sur le montant payé, frais de service compris. Un remboursement partiel
              inclut la part correspondante des frais de service.
            </p>
          </>
        ),
      },
      {
        title: "7. Avis",
        body: (
          <p>
            Seuls les clients dont la commande a été livrée peuvent noter un produit. Les avis doivent être honnêtes
            et respectueux ; Zariha peut retirer un avis injurieux, trompeur ou sans rapport avec le produit.
          </p>
        ),
      },
      {
        title: "8. Responsabilité",
        body: (
          <p>
            Chaque boutique est responsable de ses produits, de leur description et de leur conformité. Zariha fait
            ses meilleurs efforts pour assurer la disponibilité du site, sans pouvoir garantir une absence totale
            d'interruption.
          </p>
        ),
      },
      {
        title: "9. Droit applicable",
        body: (
          <p>
            Ces conditions sont soumises au droit de la République Démocratique du Congo. En cas de désaccord, une
            solution amiable est recherchée en priorité ; à défaut, les tribunaux de Kinshasa sont compétents.
          </p>
        ),
      },
    ],
  },

  "conditions-vendeur": {
    title: "Conditions vendeur",
    intro:
      "Ces conditions complètent les conditions générales d'utilisation pour les boutiques qui vendent sur Zariha.",
    sections: [
      {
        title: "1. Ouverture d'une boutique",
        body: (
          <p>
            Toute boutique est soumise à une candidature, avec une pièce d'identité valide du responsable. Zariha
            peut accepter ou refuser une candidature. En cas de refus, la pièce d'identité est supprimée.
          </p>
        ),
      },
      {
        title: "2. Produits",
        body: (
          <>
            <p>
              Le vendeur publie des produits qu'il détient ou peut se procurer, avec des photos et des descriptions
              fidèles, un prix exact et un stock à jour.
            </p>
            <p>
              Sont interdits : les contrefaçons, les produits illégaux, dangereux ou volés, les médicaments, les
              armes, et tout produit contraire à la loi congolaise. Zariha peut retirer un produit sans préavis.
            </p>
          </>
        ),
      },
      {
        title: "3. Commandes et livraison",
        body: (
          <p>
            Le vendeur confirme ou refuse chaque commande rapidement, l'expédie dans les délais annoncés et met à
            jour son statut sur Zariha. Il répond aux réclamations des clients transmises par Zariha.
          </p>
        ),
      },
      {
        title: "4. Commission et versements",
        body: (
          <>
            <p>
              Le vendeur fixe le prix de ses produits. Les frais de service (paiement MaishaPay et service Zariha)
              sont payés par le client en plus de ce prix : le prix affiché aux clients les inclut, et le formulaire
              produit montre le prix affiché et le montant reçu. Ces frais ne sont pas prélevés sur le vendeur.
            </p>
            <p>
              Zariha perçoit une commission sur chaque vente, calculée sur le prix fixé par le vendeur, dont le taux
              est affiché dans l'espace vendeur. Toute modification des taux est annoncée à l'avance et ne s'applique
              qu'aux commandes passées après son entrée en vigueur.
            </p>
            <p>
              Tous les paiements se font en ligne (Mobile Money ou carte), y compris « à la livraison », où le client
              paie avec le lien reçu par email. Les sommes sont bloquées jusqu'à la livraison, puis versées au vendeur
              sur demande depuis l'espace Finances.
            </p>
          </>
        ),
      },
      {
        title: "5. Litiges et remboursements",
        body: (
          <p>
            Si une réclamation est fondée (produit non livré, non conforme ou abîmé), le vendeur échange ou rembourse
            le produit. Un remboursement accordé est déduit des sommes dues au vendeur.
          </p>
        ),
      },
      {
        title: "6. Suspension",
        body: (
          <p>
            En cas de fraude, de produits interdits, de plaintes répétées ou de non-respect de ces conditions, Zariha
            peut suspendre la boutique. Les sommes dues pour des commandes livrées restent versées, sous déduction des
            remboursements éventuels.
          </p>
        ),
      },
    ],
  },

  "politique-confidentialite": {
    title: "Politique de confidentialité",
    intro: `Zariha protège vos données personnelles conformément à ${LAW}. Cette page explique ce que nous collectons, pourquoi, et vos droits.`,
    sections: [
      {
        title: "Responsable",
        body: <p>{EDITOR.name} — contact : {EDITOR.email}.</p>,
      },
      {
        title: "Données collectées",
        body: (
          <ul>
            <li><strong>Compte</strong> : nom, prénom, e-mail, téléphone, mot de passe (chiffré).</li>
            <li><strong>Commandes</strong> : adresses de livraison (ville, commune), produits achetés, montants.</li>
            <li><strong>Paiements</strong> : statut et référence du paiement, numéro Mobile Money utilisé. Les numéros de carte sont traités par MaishaPay et jamais conservés par Zariha.</li>
            <li><strong>Vendeurs</strong> : informations de la boutique et pièce d'identité du responsable.</li>
            <li><strong>Avis</strong> : note et commentaire publiés avec votre prénom.</li>
            <li><strong>Technique</strong> : adresse IP et journaux de connexion, pour la sécurité et la lutte contre la fraude.</li>
          </ul>
        ),
      },
      {
        title: "Utilisation",
        body: (
          <ul>
            <li>Traiter vos commandes, paiements, livraisons et réclamations.</li>
            <li>Vous envoyer les e-mails liés à vos commandes.</li>
            <li>Avec votre accord seulement : rappels de panier et alertes sur vos favoris. Chaque e-mail contient un lien de désinscription.</li>
            <li>Vérifier l'identité des vendeurs et prévenir la fraude.</li>
          </ul>
        ),
      },
      {
        title: "Partage",
        body: (
          <>
            <p>Vos données ne sont jamais vendues. Elles sont transmises uniquement :</p>
            <ul>
              <li>à la boutique concernée par votre commande (nom, téléphone, adresse de livraison) ;</li>
              <li>à MaishaPay, pour le paiement ;</li>
              <li>à Google, si vous utilisez « Se connecter avec Google » ou l'autocomplétion d'adresse ;</li>
              <li>à notre hébergeur ({HOST}) ;</li>
              <li>aux autorités, si la loi l'exige.</li>
            </ul>
          </>
        ),
      },
      {
        title: "Durée de conservation",
        body: (
          <ul>
            <li>Compte : tant qu'il est actif, puis supprimé sur demande.</li>
            <li>Commandes et factures : durée légale de conservation des pièces comptables.</li>
            <li>Pièce d'identité d'un vendeur : supprimée dès le refus de la candidature ; conservée pendant l'activité de la boutique sinon.</li>
          </ul>
        ),
      },
      {
        title: "Cookies et stockage local",
        id: "cookies",
        body: (
          <>
            <p>
              Zariha n'utilise ni cookie publicitaire ni outil de mesure d'audience. Le site enregistre seulement dans
              votre navigateur ce qui est nécessaire à son fonctionnement : votre session de connexion et votre panier.
            </p>
            <p>
              Les polices d'écriture sont chargées depuis Google Fonts, et les services Google (connexion, adresses) ne
              sont chargés que lorsque vous les utilisez.
            </p>
          </>
        ),
      },
      {
        title: "Vos droits",
        body: (
          <p>
            Vous pouvez accéder à vos données, les corriger ou demander leur suppression, et retirer votre accord aux
            e-mails de relance à tout moment depuis votre profil. Pour toute demande : {EDITOR.email}.
          </p>
        ),
      },
      {
        title: "Sécurité",
        body: (
          <p>
            Mots de passe chiffrés, accès restreint aux pièces d'identité, sauvegardes quotidiennes : nous prenons les
            mesures nécessaires pour protéger vos données.
          </p>
        ),
      },
    ],
  },
};
