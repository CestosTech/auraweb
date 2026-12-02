import { command } from "../utils/commandApi";
import { DEFAULT_SITE_ORIGIN } from "./seo";

export function businessShareUrl(kind: string, id: string): string {
  const paths: Record<string, string> = { restaurant: "/", supermarket: "/groceries", property: "/homes", motors: "/motors", lifestyle: "/lifestyle" };
  const url = new URL(paths[kind], DEFAULT_SITE_ORIGIN);
  url.searchParams.set(kind === "restaurant" ? "kitchen" : "business", id);
  return url.toString();
}

export async function auraShareUrl(rawUrl: string): Promise<string> {
  try {
    const url = new URL(rawUrl, location.origin);
    const target = `${url.pathname}${url.search}`;
    const referral = await command<{ code: string }>("/v1/aura-points/share", { target });
    url.searchParams.set("aura_ref", referral.code);
    return url.toString();
  } catch {
    return rawUrl;
  }
}
