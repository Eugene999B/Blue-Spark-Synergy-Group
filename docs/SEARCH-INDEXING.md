# Search discovery and Search Console

Use the **URL prefix** property `https://bluesparksynergygroup.com/` in Google Search Console. Under HTML tag verification, copy only the value of the `content` attribute into `GOOGLE_SITE_VERIFICATION` on Railway's **blue-spark-web** service. From a CLI already linked to this project:

```sh
railway variable set GOOGLE_SITE_VERIFICATION="REPLACE_WITH_GOOGLE_CONTENT_VALUE" --service blue-spark-web --environment production
```

Wait for the deployment. Click Verify in Search Console; retain the variable to preserve verification. No DNS change is required for the URL-prefix method. A Domain property requires DNS verification. Submit `https://bluesparksynergygroup.com/sitemap.xml` and request indexing for the home page.

For the customer portal, optionally verify a separate URL-prefix property `https://customer.bluesparksynergygroup.com/` using its own HTML tag token on **blue-spark-customer** (same variable name). Submit its own `sitemap.xml`. The customer login entry is public; account data, authenticated views, staff workspace, APIs, recovery and document verification pages are not intended for indexing and retain noindex controls.

The old Railway domains remain functional but are noindexed. Canonical public pages and each host's sitemap distinguish the official domains. Never add private customer records or staff pages to a sitemap. Search engines decide whether and when to index pages; verification is not a guarantee of placement.

## Alternative: HTML verification file

In Search Console choose HTML file, download the file and copy its exact filename (`google...html`). Set `GOOGLE_SITE_VERIFICATION_FILE` to that filename on the matching public Railway service. After redeploying, the verification file is available at the root of that official domain with Google's expected content. Do not change the existing HTML verification variable. This route never exposes the file on the staff portal or legacy Railway hosts.
