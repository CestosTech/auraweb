// English and French for the main customer screens. No library: a key ->
// text dictionary per language, "{name}" placeholders, and a tiny store so
// any component can read the language with useT() without a provider.
// Text without a French entry stays English.
import { useCallback, useSyncExternalStore } from "react";
import { label } from "./model";

export type Lang = "en" | "fr";
export const LANG_KEY = "aura.lang";

const en = {
  // Navigation and header
  "nav.apps": "Main apps",
  "nav.events": "Events",
  "nav.community": "Community",
  "nav.food": "Food",
  "nav.groceries": "Groceries",
  "nav.shopping": "Shopping",
  "nav.homes": "Homes",
  "nav.motors": "Motors",
  "nav.services": "Services",
  "header.saved": "Saved items",
  "header.messages": "Messages",
  "header.messagesUnread": "Messages, unread messages",
  "header.notifications": "Notifications",
  "header.business": "Business workspace",
  "header.account": "Account",
  "header.admin": "Administration",
  "footer.business": "For businesses",
  "footer.cookies": "Cookie settings",

  // Cookie consent
  "consent.label": "Cookie choices",
  "consent.title": "Your privacy on Aura",
  "consent.body": "We use essential storage to keep you signed in and to remember your basket and language. With your permission we also collect anonymous usage statistics to improve Aura.",
  "consent.accept": "Accept analytics",
  "consent.decline": "Decline non-essential",
  "consent.policy": "Privacy Policy",

  // Not found
  "notFound.eyebrow": "ERROR 404",
  "notFound.title": "We couldn't find that page",
  "notFound.body": "The link may be old, or the page may have moved. Try searching Aura or go back to the home page.",
  "notFound.searchLabel": "Search Aura",
  "notFound.searchPlaceholder": "Search dishes, groceries, homes…",
  "notFound.search": "Search",
  "notFound.home": "Go to the home page",
  "notFound.popular": "Popular sections",
  "lang.label": "Language",
  "lang.intro": "Choose the language for Aura on this device.",
  "offline": "You're offline. Some things may not load.",
  "dialog.close": "Close dialog",
  "dialog.closeButton": "Close",

  // Home and catalog
  "home.familiar": "Your kind of meal",
  "home.familiarEyebrow": "INSPIRED BY YOUR PAST PICKS",
  "home.blackFriday": "Black Friday finds",
  "home.blackFridayEyebrow": "LIMITED-TIME PRICES",
  "home.popular": "Popular dishes",
  "home.popularEyebrow": "FROM LOCAL KITCHENS",
  "home.sale": "On sale today",
  "home.saleEyebrow": "A LITTLE MORE VALUE",
  "home.kitchens": "Meet the kitchens",
  "home.exploreKitchens": "Explore kitchens",
  "home.more": "More to explore",
  "home.finds": "{n} finds for you",
  "home.saved": "{n} saved",
  "home.all": "All",
  "home.allKitchens": "All kitchens",
  "home.allShops": "All shops",
  "sort.label": "Sort items",
  "sort.featured": "Featured",
  "sort.sale": "On sale",
  "sort.low": "Lowest price",
  "sort.high": "Highest price",
  "empty.noMatch": "No items match",
  "empty.noMatchHint": "Try a different category or reset the filters.",
  "empty.reset": "Reset filters",
  "empty.noSaved": "No saved items yet",
  "empty.noSavedHint": "Tap the heart on any item to save it here.",
  "empty.browse": "Browse items",
  "tabs.shopping": "Shopping",
  "tabs.shops": "Shops",
  "tabs.saved": "Saved",
  "tabs.basket": "Basket",
  "tabs.cart": "Cart",
  "filters.open": "Advanced filters",

  // Search
  "search.food": "Search dishes and kitchens",
  "search.grocery": "Search groceries and stores",
  "search.lifestyle": "Search shopping",
  "search.property": "Search homes",
  "search.motor": "Search motors",
  "search.menu": "Search this menu",
  "search.clear": "Clear search",
  "search.results": "Search results",
  "search.none": "No results for “{q}”",
  "search.noneHint": "Check the spelling or try another word.",
  "search.didYouMean": "Did you mean “{s}”?",
  "search.places": "Places",
  "search.dishes": "Dishes",
  "search.groceries": "Groceries",
  "search.items": "Items",

  // Basket
  "basket.title": "Your basket",
  "basket.cartTitle": "Your Shopping cart",
  "basket.empty": "Your basket is waiting",
  "basket.emptyHint": "Find something you like and add it here.",
  "basket.less": "Reduce quantity of {name}",
  "basket.more": "Increase quantity of {name}",
  "basket.remove": "Remove item",
  "basket.subtotal": "Items subtotal",
  "basket.checkout": "Continue to checkout",
  "basket.wait": "Please wait...",

  // Checkout
  "checkout.title": "The final details.",
  "checkout.intro": "Check your summary and place your order here.",
  "checkout.summary": "Order summary",
  "checkout.updating": "Updating your total...",
  "checkout.items": "Items",
  "checkout.delivery": "Delivery",
  "checkout.deliveryTo": "Delivery to {zone}",
  "checkout.tax": "Tax",
  "checkout.discount": "Discount",
  "checkout.promo": "Promo {code}",
  "checkout.points": "Aura Points ({n})",
  "checkout.tip": "Tip for your rider",
  "checkout.total": "Total",
  "checkout.tipTitle": "Tip your rider",
  "checkout.tipHint": "Your tip is for the rider who brings your order.",
  "checkout.mode": "How are we serving you?",
  "checkout.pickup": "Pickup",
  "checkout.dineIn": "Dine in",
  "checkout.name": "Full name",
  "checkout.phone": "Phone number",
  "checkout.deliveryDetails": "Delivery details",
  "checkout.chooseAddress": "Choose your delivery address and map pin.",
  "checkout.changeSpot": "Change delivery spot",
  "checkout.chooseSpot": "Choose delivery spot",
  "checkout.payment": "Payment preference",
  "checkout.cashUsd": "Cash USD",
  "checkout.cashLrd": "Cash LRD",
  "checkout.placing": "Placing order...",
  "checkout.retry": "Retry order confirmation",
  "checkout.place": "Place order · {total}",
  "checkout.unavailable": "Total unavailable",
  "checkout.placed": "Order submitted. You can track it in Orders.",
  "checkout.scheduled": "Order scheduled. You can track it in Orders.",

  // When: now or later
  "when.label": "When",
  "when.asap": "As soon as possible",
  "when.rideNow": "Ride now",
  "when.schedule": "Schedule",
  "when.day": "Day",
  "when.time": "Time (GMT)",
  "when.today": "Today",
  "when.tomorrow": "Tomorrow",
  "when.none": "No times left. Choose another day.",
  "when.scheduledFor": "Scheduled for {when}",
  "when.invalidOrder": "Choose a time between 30 minutes and 7 days from now.",
  "when.invalidRide": "Choose a time between 20 minutes and 7 days from now.",
  "when.closed": "{name} is closed at that time. Choose another time.",
  "when.thisBusiness": "This business",

  // Orders
  "orders.title": "Your orders",
  "orders.filter": "Filter orders",
  "orders.active": "Active",
  "orders.delivered": "Delivered",
  "orders.cancelled": "Cancelled",
  "orders.empty": "Your orders will appear here",
  "orders.noActive": "No active orders",
  "orders.noDelivered": "No delivered orders",
  "orders.noCancelled": "No cancelled orders",
  "orders.count": "{n} items · {total}",
  "orders.pay": "Pay with MoMo",
  "orders.rate": "Rate your order",
  "order.details": "Order details",
  "order.progress": "Order progress",
  "order.cancel": "Cancel order",
  "order.help": "Get help",
  "order.waitingKitchen": "Waiting for kitchen confirmation",
  "order.waitingShop": "Waiting for shop confirmation",

  // Receipt
  "receipt.button": "Receipt",
  "receipt.opening": "Opening…",
  "receipt.subtotal": "Subtotal",
  "receipt.tip": "Rider tip",
  "receipt.payment": "Payment: {details}",
  "receipt.ref": "Ref {ref}",
  "receipt.refundSent": "Refund sent: {amount}",
  "receipt.refundAgreed": "Refund agreed: {amount}",
  "pay.momo-mtn": "MTN MoMo",
  "pay.orange-money": "Orange Money",
  "pay.cod-usd": "Cash (USD)",
  "pay.cod-lrd": "Cash (LRD)",
  "paid.confirmed_manual": "Paid",
  "paid.cash_collected": "Paid in cash",
  "paid.paid": "Paid",
  "paid.pending": "Not paid yet",
  "paid.receipt_uploaded": "Payment being checked",
  "paid.receipt_rejected": "Payment not confirmed",

  // Rides
  "rides.upcoming": "Upcoming trips",
  "rides.cancelTrip": "Cancel trip",
  "rides.cancelAsk": "Cancel this trip?",
  "rides.cancelBody": "We will not look for a driver for it.",
  "rides.cancelled": "Trip cancelled.",
  "rides.scheduledToast": "Trip scheduled.",
} as const;

export type Key = keyof typeof en;

const fr: Partial<Record<Key, string>> = {
  "nav.apps": "Applications principales",
  "nav.events": "Événements",
  "nav.community": "Communauté",
  "nav.food": "Repas",
  "nav.groceries": "Épicerie",
  "nav.shopping": "Boutique",
  "nav.homes": "Immobilier",
  "nav.motors": "Véhicules",
  "nav.services": "Services",
  "header.saved": "Favoris",
  "header.messages": "Messages",
  "header.messagesUnread": "Messages, messages non lus",
  "header.notifications": "Notifications",
  "header.business": "Espace professionnel",
  "header.account": "Compte",
  "header.admin": "Administration",
  "footer.business": "Pour les entreprises",
  "footer.cookies": "Paramètres des cookies",
  "consent.label": "Choix des cookies",
  "consent.title": "Votre vie privée sur Aura",
  "consent.body": "Nous utilisons un stockage essentiel pour garder votre session, votre panier et votre langue. Avec votre accord, nous collectons aussi des statistiques d'utilisation anonymes pour améliorer Aura.",
  "consent.accept": "Accepter les statistiques",
  "consent.decline": "Refuser le non essentiel",
  "consent.policy": "Politique de confidentialité",
  "notFound.eyebrow": "ERREUR 404",
  "notFound.title": "Page introuvable",
  "notFound.body": "Le lien est peut-être ancien ou la page a été déplacée. Faites une recherche sur Aura ou revenez à l'accueil.",
  "notFound.searchLabel": "Rechercher sur Aura",
  "notFound.searchPlaceholder": "Plats, épicerie, logements…",
  "notFound.search": "Rechercher",
  "notFound.home": "Aller à l'accueil",
  "notFound.popular": "Rubriques populaires",
  "lang.label": "Langue",
  "lang.intro": "Choisissez la langue d’Aura sur cet appareil.",
  "offline": "Vous êtes hors ligne. Certains contenus peuvent ne pas se charger.",
  "dialog.close": "Fermer la fenêtre",
  "dialog.closeButton": "Fermer",

  "home.familiar": "Des plats qui vous ressemblent",
  "home.familiarEyebrow": "INSPIRÉ DE VOS CHOIX",
  "home.blackFriday": "Les bons plans du Black Friday",
  "home.blackFridayEyebrow": "PRIX À DURÉE LIMITÉE",
  "home.popular": "Plats populaires",
  "home.popularEyebrow": "DES CUISINES DU COIN",
  "home.sale": "En promo aujourd’hui",
  "home.saleEyebrow": "UN PETIT PLUS",
  "home.kitchens": "Découvrez les cuisines",
  "home.exploreKitchens": "Voir les cuisines",
  "home.more": "Encore plus à découvrir",
  "home.finds": "{n} trouvailles pour vous",
  "home.saved": "{n} en favoris",
  "home.all": "Tout",
  "home.allKitchens": "Toutes les cuisines",
  "home.allShops": "Toutes les boutiques",
  "sort.label": "Trier les articles",
  "sort.featured": "À la une",
  "sort.sale": "En promo",
  "sort.low": "Prix croissant",
  "sort.high": "Prix décroissant",
  "empty.noMatch": "Aucun article ne correspond",
  "empty.noMatchHint": "Essayez une autre catégorie ou réinitialisez les filtres.",
  "empty.reset": "Réinitialiser les filtres",
  "empty.noSaved": "Aucun favori pour l’instant",
  "empty.noSavedHint": "Touchez le cœur d’un article pour l’enregistrer ici.",
  "empty.browse": "Voir les articles",
  "tabs.shopping": "Boutique",
  "tabs.shops": "Magasins",
  "tabs.saved": "Favoris",
  "tabs.basket": "Panier",
  "tabs.cart": "Panier",
  "filters.open": "Filtres avancés",

  "search.food": "Rechercher des plats et des cuisines",
  "search.grocery": "Rechercher des produits et des magasins",
  "search.lifestyle": "Rechercher des articles",
  "search.property": "Rechercher un logement",
  "search.motor": "Rechercher un véhicule",
  "search.menu": "Rechercher dans ce menu",
  "search.clear": "Effacer la recherche",
  "search.results": "Résultats de recherche",
  "search.none": "Aucun résultat pour « {q} »",
  "search.noneHint": "Vérifiez l’orthographe ou essayez un autre mot.",
  "search.didYouMean": "Vouliez-vous dire « {s} » ?",
  "search.places": "Établissements",
  "search.dishes": "Plats",
  "search.groceries": "Épicerie",
  "search.items": "Articles",

  "basket.title": "Votre panier",
  "basket.cartTitle": "Votre panier",
  "basket.empty": "Votre panier vous attend",
  "basket.emptyHint": "Trouvez quelque chose qui vous plaît et ajoutez-le ici.",
  "basket.less": "Diminuer la quantité de {name}",
  "basket.more": "Augmenter la quantité de {name}",
  "basket.remove": "Retirer l’article",
  "basket.subtotal": "Sous-total des articles",
  "basket.checkout": "Commander",
  "basket.wait": "Veuillez patienter…",

  "checkout.title": "Derniers détails",
  "checkout.intro": "Vérifiez le récapitulatif et passez votre commande ici.",
  "checkout.summary": "Récapitulatif de la commande",
  "checkout.updating": "Mise à jour du total…",
  "checkout.items": "Articles",
  "checkout.delivery": "Livraison",
  "checkout.deliveryTo": "Livraison à {zone}",
  "checkout.tax": "Taxes",
  "checkout.discount": "Remise",
  "checkout.promo": "Code promo {code}",
  "checkout.points": "Points Aura ({n})",
  "checkout.tip": "Pourboire pour le livreur",
  "checkout.total": "Total",
  "checkout.tipTitle": "Un pourboire pour votre livreur",
  "checkout.tipHint": "Votre pourboire revient au livreur qui vous apporte la commande.",
  "checkout.mode": "Comment souhaitez-vous être servi ?",
  "checkout.pickup": "À emporter",
  "checkout.dineIn": "Sur place",
  "checkout.name": "Nom complet",
  "checkout.phone": "Numéro de téléphone",
  "checkout.deliveryDetails": "Adresse de livraison",
  "checkout.chooseAddress": "Choisissez votre adresse et placez le repère sur la carte.",
  "checkout.changeSpot": "Modifier le lieu de livraison",
  "checkout.chooseSpot": "Choisir le lieu de livraison",
  "checkout.payment": "Mode de paiement",
  "checkout.cashUsd": "Espèces USD",
  "checkout.cashLrd": "Espèces LRD",
  "checkout.placing": "Envoi de la commande…",
  "checkout.retry": "Réessayer la confirmation",
  "checkout.place": "Commander · {total}",
  "checkout.unavailable": "Total indisponible",
  "checkout.placed": "Commande envoyée. Suivez-la dans Commandes.",
  "checkout.scheduled": "Commande programmée. Suivez-la dans Commandes.",

  "when.label": "Quand",
  "when.asap": "Dès que possible",
  "when.rideNow": "Partir maintenant",
  "when.schedule": "Programmer",
  "when.day": "Jour",
  "when.time": "Heure (GMT)",
  "when.today": "Aujourd’hui",
  "when.tomorrow": "Demain",
  "when.none": "Plus de créneaux ce jour-là. Choisissez un autre jour.",
  "when.scheduledFor": "Prévue pour {when}",
  "when.invalidOrder": "Choisissez une heure entre 30 minutes et 7 jours à partir de maintenant.",
  "when.invalidRide": "Choisissez une heure entre 20 minutes et 7 jours à partir de maintenant.",
  "when.closed": "{name} est fermé à cette heure-là. Choisissez une autre heure.",
  "when.thisBusiness": "Cet établissement",

  "orders.title": "Vos commandes",
  "orders.filter": "Filtrer les commandes",
  "orders.active": "En cours",
  "orders.delivered": "Livrées",
  "orders.cancelled": "Annulées",
  "orders.empty": "Vos commandes apparaîtront ici",
  "orders.noActive": "Aucune commande en cours",
  "orders.noDelivered": "Aucune commande livrée",
  "orders.noCancelled": "Aucune commande annulée",
  "orders.count": "{n} articles · {total}",
  "orders.pay": "Payer avec MoMo",
  "orders.rate": "Noter votre commande",
  "order.details": "Détails de la commande",
  "order.progress": "Suivi de la commande",
  "order.cancel": "Annuler la commande",
  "order.help": "Obtenir de l’aide",
  "order.waitingKitchen": "En attente de confirmation de la cuisine",
  "order.waitingShop": "En attente de confirmation de la boutique",

  "receipt.button": "Reçu",
  "receipt.opening": "Ouverture…",
  "receipt.subtotal": "Sous-total",
  "receipt.tip": "Pourboire du livreur",
  "receipt.payment": "Paiement : {details}",
  "receipt.ref": "Réf. {ref}",
  "receipt.refundSent": "Remboursement envoyé : {amount}",
  "receipt.refundAgreed": "Remboursement accordé : {amount}",
  "pay.cod-usd": "Espèces (USD)",
  "pay.cod-lrd": "Espèces (LRD)",
  "paid.confirmed_manual": "Payée",
  "paid.cash_collected": "Payée en espèces",
  "paid.paid": "Payée",
  "paid.pending": "Pas encore payée",
  "paid.receipt_uploaded": "Paiement en cours de vérification",
  "paid.receipt_rejected": "Paiement non confirmé",

  "rides.upcoming": "Trajets à venir",
  "rides.cancelTrip": "Annuler le trajet",
  "rides.cancelAsk": "Annuler ce trajet ?",
  "rides.cancelBody": "Nous ne chercherons pas de chauffeur pour ce trajet.",
  "rides.cancelled": "Trajet annulé.",
  "rides.scheduledToast": "Trajet programmé.",
};

/** Order and ride status words. English falls back to the tidied status name. */
const frStatus: Record<string, string> = {
  received: "Reçue",
  accepted: "Acceptée",
  preparing: "En préparation",
  plating: "En dressage",
  ready: "Prête",
  ready_for_pickup: "Prête à récupérer",
  assigned: "Livreur attribué",
  picked_up: "Récupérée",
  out_for_delivery: "En livraison",
  on_the_way: "En route",
  delivered: "Livrée",
  completed: "Terminée",
  cancelled: "Annulée",
  rejected: "Refusée",
  scheduled: "Programmée",
  requested: "Demandée",
  searching: "Recherche d’un chauffeur",
  expired: "Expirée",
};

const dictionaries: Record<Lang, Partial<Record<Key, string>>> = { en, fr };

function initialLang(): Lang {
  try {
    const stored = localStorage.getItem(LANG_KEY);
    if (stored === "en" || stored === "fr") return stored;
  } catch {}
  const browser = typeof navigator !== "undefined" ? String(navigator.language || "") : "";
  return /^fr/i.test(browser) ? "fr" : "en";
}

let current: Lang = initialLang();
const listeners = new Set<() => void>();
if (typeof document !== "undefined") document.documentElement.lang = current;

export const getLang = () => current;

export function setLang(lang: Lang) {
  current = lang;
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {}
  if (typeof document !== "undefined") document.documentElement.lang = lang;
  listeners.forEach((f) => f());
}

const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => listeners.delete(f);
};

export function translate(lang: Lang, key: Key, vars?: Record<string, string | number>) {
  const text: string = dictionaries[lang][key] ?? en[key] ?? key;
  return vars ? text.replace(/\{(\w+)\}/g, (m, name) => (name in vars ? String(vars[name]) : m)) : text;
}

export const hasKey = (key: string): key is Key => key in en;

export type Translate = (key: Key, vars?: Record<string, string | number>) => string;

export function useLang() {
  return useSyncExternalStore(subscribe, getLang, getLang);
}

/** `const tr = useT(); tr("checkout.total")`. */
export function useT(): Translate {
  const lang = useLang();
  return useCallback((key: Key, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);
}

/** "Preparing" / "En préparation". */
export function statusText(lang: Lang, status: unknown) {
  const key = String(status || "").toLowerCase().replace(/-/g, "_");
  return (lang === "fr" && frStatus[key]) || label(status);
}
