// Search eligibility is intentionally deny-by-default. Authentication remains independent.
export const COMPANY_SEARCH_PATHS = ["/", "/company/help", "/company/security"] as const;
export const COMPANY_SEARCH_IMAGES: Readonly<Record<string, readonly string[]>> = {
 "/": ["/logo-official.svg", "/images/brand-logo.png", "/images/enterprise-team.webp", "/images/enterprise-work.webp", "/images/mobile-account.webp"],
};
export const CUSTOMER_SEARCH_PATHS = ["/customer/login"] as const;
export function searchPaths(portal: string | undefined, host: string, officialHost: string | undefined): readonly string[] {
 if (!officialHost || host !== officialHost) return [];
 if (portal === "company") return COMPANY_SEARCH_PATHS;
 if (portal === "customer") return CUSTOMER_SEARCH_PATHS;
 return [];
}
export function indexablePage(portal: string | undefined, host: string, officialHost: string | undefined, path: string, hasCustomerSession: boolean): boolean {
 return !(portal === "customer" && hasCustomerSession) && searchPaths(portal, host, officialHost).includes(path);
}
export function sitemapXml(origin: string, paths: readonly string[], images: Readonly<Record<string, readonly string[]>> = {}): string {
 const imageNamespace = paths.some(path=>images[path]?.length) ? ' xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"' : "";
 return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'+imageNamespace+'>\n'+paths.map(path=>`  <url><loc>${origin}${path}</loc>${(images[path]||[]).map(image=>`<image:image><image:loc>${origin}${image}</image:loc></image:image>`).join("")}</url>`).join("\n")+"\n</urlset>\n";
}
