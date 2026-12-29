// Search eligibility is intentionally deny-by-default. Authentication remains independent.
export const COMPANY_SEARCH_PATHS = ["/", "/company/help", "/company/security"] as const;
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
export function sitemapXml(origin: string, paths: readonly string[]): string {
 return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+paths.map(path=>`  <url><loc>${origin}${path}</loc></url>`).join("\n")+"\n</urlset>\n";
}
