// When a part of Aura has nothing listed yet, the empty page becomes an
// invitation: list your own, or invite someone who should. Same sections and
// copy as the mobile app (lib/widgets/grow_empty_state.dart).
import {
  BriefcaseBusiness, CalendarDays, Car, CarTaxiFront, Check, House, MessagesSquare,
  Plus, Radio, Share2, ShoppingBasket, Store, UtensilsCrossed, type LucideIcon,
} from "lucide-react";
import { go, usePlatform } from "./context";
import { useLang, type Lang } from "./i18n";
import { auraShareUrl } from "./share";
import "./grow-empty.css";

export type GrowKind = "restaurant" | "supermarket" | "property" | "motors" | "lifestyle"
  | "service" | "event" | "community" | "live" | "rides";

type Copy = { title: string; message: string; perks: string[]; create: string; invite: string; inviteText: string };
type Section = { icon: LucideIcon; color: string; path: string; en: Copy; fr: Copy };

const business = { en: ["Free to join", "Customers across Liberia", "Run it from your phone"], fr: ["Inscription gratuite", "Des clients dans tout le Libéria", "Tout se gère depuis votre téléphone"] };

export const GROW: Record<GrowKind, Section> = {
  restaurant: {
    icon: UtensilsCrossed, color: "#048747", path: "/portal?kind=restaurant&create=1",
    en: { title: "Bring your kitchen to Aura", message: "No kitchens are taking orders here yet. List your menu and get orders for delivery, pickup and dine-in.", perks: business.en, create: "List your kitchen", invite: "Invite a restaurant", inviteText: "Do you run a kitchen or restaurant in Liberia? List your menu on Aura and take orders for delivery, pickup and dine-in." },
    fr: { title: "Amenez votre cuisine sur Aura", message: "Aucune cuisine ne prend encore de commandes ici. Publiez votre menu et recevez des commandes en livraison, à emporter et sur place.", perks: business.fr, create: "Publier votre cuisine", invite: "Inviter un restaurant", inviteText: "Vous tenez une cuisine ou un restaurant au Libéria ? Publiez votre menu sur Aura et recevez des commandes." },
  },
  supermarket: {
    icon: ShoppingBasket, color: "#059669", path: "/portal?kind=supermarket&create=1",
    en: { title: "Stock the shelves", message: "No grocery shops are open here yet. List your shop and deliver everyday essentials to your neighbours.", perks: business.en, create: "List your shop", invite: "Invite a shop owner", inviteText: "Run a supermarket or mini-mart? Sell your groceries on Aura and deliver to customers across Liberia." },
    fr: { title: "Remplissez les rayons", message: "Aucune épicerie n'est encore ouverte ici. Publiez votre magasin et livrez l'essentiel à vos voisins.", perks: business.fr, create: "Publier votre magasin", invite: "Inviter un commerçant", inviteText: "Vous tenez un supermarché ou une supérette ? Vendez vos produits sur Aura et livrez dans tout le Libéria." },
  },
  property: {
    icon: House, color: "#0284c7", path: "/portal?kind=property&create=1",
    en: { title: "Homes are coming to Aura", message: "No properties are listed yet. Agents and landlords can list homes, apartments and land for rent or sale.", perks: ["Free to list", "Reach renters and buyers", "Chat in the app"], create: "List your property", invite: "Invite a property agent", inviteText: "Are you a property agent or landlord? List your homes, apartments and land on Aura and reach renters and buyers across Liberia." },
    fr: { title: "Les logements arrivent sur Aura", message: "Aucun bien n'est encore publié. Agents et propriétaires peuvent publier maisons, appartements et terrains à louer ou à vendre.", perks: ["Publication gratuite", "Touchez locataires et acheteurs", "Discutez dans l'app"], create: "Publier votre bien", invite: "Inviter un agent immobilier", inviteText: "Agent immobilier ou propriétaire ? Publiez vos biens sur Aura et touchez locataires et acheteurs dans tout le Libéria." },
  },
  motors: {
    icon: Car, color: "#d97706", path: "/portal?kind=motors&create=1",
    en: { title: "Sell your ride on Aura", message: "No vehicles are listed yet. Dealers and owners can list cars, motorbikes and kekehs for sale or rent.", perks: ["Free to list", "Buyers across Liberia", "Chat in the app"], create: "List a vehicle", invite: "Invite a car dealer", inviteText: "Selling cars, motorbikes or kekehs? List them on Aura and reach buyers across Liberia." },
    fr: { title: "Vendez votre véhicule sur Aura", message: "Aucun véhicule n'est encore publié. Concessionnaires et particuliers peuvent publier voitures, motos et kekehs à vendre ou à louer.", perks: ["Publication gratuite", "Des acheteurs dans tout le Libéria", "Discutez dans l'app"], create: "Publier un véhicule", invite: "Inviter un concessionnaire", inviteText: "Vous vendez des voitures, motos ou kekehs ? Publiez-les sur Aura et touchez des acheteurs dans tout le Libéria." },
  },
  lifestyle: {
    icon: Store, color: "#9333ea", path: "/portal?kind=lifestyle&create=1",
    en: { title: "Open your shop on Aura", message: "No shops are selling here yet. List fashion, beauty, electronics and more, and sell to customers across Liberia.", perks: business.en, create: "Open your shop", invite: "Invite a seller", inviteText: "Sell fashion, beauty, electronics or home goods? Open your shop on Aura and sell to customers across Liberia." },
    fr: { title: "Ouvrez votre boutique sur Aura", message: "Aucune boutique ne vend encore ici. Publiez mode, beauté, électronique et plus, et vendez dans tout le Libéria.", perks: business.fr, create: "Ouvrir votre boutique", invite: "Inviter un vendeur", inviteText: "Vous vendez mode, beauté, électronique ou maison ? Ouvrez votre boutique sur Aura." },
  },
  service: {
    icon: BriefcaseBusiness, color: "#048747", path: "/services",
    en: { title: "Great local work starts here", message: "No services are listed yet. Plumbers, tailors, tutors, mechanics and more can create a free work profile and get hired.", perks: ["Free work profile", "Get hired nearby", "Collect reviews"], create: "Offer a service", invite: "Invite a pro", inviteText: "Good at what you do? Plumbers, tailors, tutors, mechanics and more get hired on Aura. Create your free work profile." },
    fr: { title: "Le bon travail local commence ici", message: "Aucun service n'est encore publié. Plombiers, tailleurs, professeurs, mécaniciens et autres peuvent créer un profil gratuit et être engagés.", perks: ["Profil gratuit", "Soyez engagé près de chez vous", "Recevez des avis"], create: "Proposer un service", invite: "Inviter un pro", inviteText: "Doué dans votre métier ? Plombiers, tailleurs, professeurs et mécaniciens trouvent des clients sur Aura." },
  },
  event: {
    icon: CalendarDays, color: "#9333ea", path: "/events",
    en: { title: "Host the first event", message: "No events are listed yet. Share a concert, workshop, church programme or community meet-up.", perks: ["Free to post", "Registrations and reminders", "Reach your neighbourhood"], create: "Create an event", invite: "Invite an organiser", inviteText: "Organising a concert, workshop or community meet-up in Liberia? Post it on Aura for free and get registrations." },
    fr: { title: "Organisez le premier événement", message: "Aucun événement n'est encore publié. Partagez un concert, un atelier, un programme d'église ou une rencontre.", perks: ["Publication gratuite", "Inscriptions et rappels", "Touchez votre quartier"], create: "Créer un événement", invite: "Inviter un organisateur", inviteText: "Vous organisez un concert, un atelier ou une rencontre au Libéria ? Publiez-le gratuitement sur Aura." },
  },
  community: {
    icon: MessagesSquare, color: "#0284c7", path: "/community",
    en: { title: "Start the conversation", message: "No posts yet. Ask a question, share local news or recommend a business you love.", perks: ["Ask neighbours", "Share local news", "Recommend businesses"], create: "Write a post", invite: "Invite friends", inviteText: "Join me on Aura: local news, questions and recommendations from people across Liberia." },
    fr: { title: "Lancez la conversation", message: "Aucune publication pour l'instant. Posez une question, partagez une nouvelle ou recommandez un commerce.", perks: ["Demandez aux voisins", "Partagez les nouvelles", "Recommandez des commerces"], create: "Écrire une publication", invite: "Inviter des amis", inviteText: "Rejoignez-moi sur Aura : nouvelles, questions et recommandations du Libéria." },
  },
  live: {
    icon: Radio, color: "#e03e2d", path: "/live",
    en: { title: "Be the first to go live", message: "No live sales right now. Businesses on Aura can show products live and take orders while customers watch.", perks: ["Sell while you show", "Orders during the live", "Replays stay up"], create: "Go live", invite: "Invite a seller", inviteText: "Sell live on Aura: show your products on video and take orders while customers watch." },
    fr: { title: "Soyez le premier en direct", message: "Aucune vente en direct pour l'instant. Les commerces sur Aura peuvent montrer leurs produits en direct et prendre des commandes.", perks: ["Vendez en montrant", "Commandes pendant le direct", "Les rediffusions restent"], create: "Passer en direct", invite: "Inviter un vendeur", inviteText: "Vendez en direct sur Aura : montrez vos produits en vidéo et prenez des commandes." },
  },
  rides: {
    icon: CarTaxiFront, color: "#d97706", path: "/portal?kind=rides&create=1",
    en: { title: "Drive with Aura", message: "Have a car, motorbike or kekeh? Earn by giving rides across Liberia.", perks: ["Set your own hours", "Get paid per trip", "Rated by riders"], create: "Become a driver", invite: "Invite a driver", inviteText: "Have a car, motorbike or kekeh? Drive with Aura and earn by giving rides across Liberia." },
    fr: { title: "Conduisez avec Aura", message: "Vous avez une voiture, une moto ou un kekeh ? Gagnez de l'argent en faisant des courses partout au Libéria.", perks: ["Vos propres horaires", "Payé à la course", "Noté par les passagers"], create: "Devenir chauffeur", invite: "Inviter un chauffeur", inviteText: "Vous avez une voiture, une moto ou un kekeh ? Conduisez avec Aura et gagnez de l'argent." },
  },
};

export const growCopy = (kind: GrowKind, lang: Lang) => GROW[kind][lang] ?? GROW[kind].en;

/** Shares the invitation for [kind]: a short message and the link to start. */
export async function shareGrowInvite(kind: GrowKind, lang: Lang, toast: (message: string) => void) {
  const copy = growCopy(kind, lang);
  const url = await auraShareUrl(new URL(GROW[kind].path, location.origin).toString());
  try {
    if (navigator.share) await navigator.share({ title: copy.invite, text: copy.inviteText, url });
    else {
      await navigator.clipboard.writeText(`${copy.inviteText}\n${url}`);
      toast(lang === "fr" ? "Invitation copiée. Collez-la dans WhatsApp ou par SMS." : "Invitation copied. Paste it in WhatsApp or SMS.");
    }
  } catch (e) {
    if ((e as Error)?.name !== "AbortError") toast(lang === "fr" ? "Impossible de partager pour le moment." : "Could not share right now.");
  }
}

export function GrowEmpty({ kind, onCreate, compact = false }: { kind: GrowKind; onCreate?: () => void; compact?: boolean }) {
  const { requireLogin, toast } = usePlatform();
  const lang = useLang();
  const section = GROW[kind], copy = growCopy(kind, lang), Icon = section.icon;
  const create = onCreate ?? (async () => {
    if (!(await requireLogin())) return;
    go(section.path);
  });
  return (
    <section className={`a-grow${compact ? " compact" : ""}`} style={{ "--grow": section.color } as React.CSSProperties} data-grow={kind}>
      <span className="a-grow-icon" aria-hidden="true"><Icon size={compact ? 22 : 30} /></span>
      <div className="a-grow-text">
        <h3>{copy.title}</h3>
        <p>{copy.message}</p>
        {!compact && (
          <ul className="a-grow-perks">
            {copy.perks.map(perk => <li key={perk}><Check size={14} aria-hidden="true" />{perk}</li>)}
          </ul>
        )}
        <div className="a-grow-actions">
          <button type="button" className="a-button" onClick={create}><Plus size={18} aria-hidden="true" />{copy.create}</button>
          <button type="button" className="a-button secondary" onClick={() => void shareGrowInvite(kind, lang, toast)}>
            <Share2 size={17} aria-hidden="true" />{copy.invite}
          </button>
        </div>
      </div>
    </section>
  );
}
