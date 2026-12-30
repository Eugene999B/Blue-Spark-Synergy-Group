/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Site-verification crawlers expect the verification meta tag in the initial HTML head.
  htmlLimitedBots: /.*/,
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        {key:"Strict-Transport-Security",value:"max-age=31536000; includeSubDomains"},
        {key:"Referrer-Policy",value:"strict-origin-when-cross-origin"},
        {key:"X-Frame-Options",value:"DENY"},
        {key:"X-Content-Type-Options",value:"nosniff"},
        {key:"Content-Security-Policy",value:"frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'"},
        {key:"Permissions-Policy",value:"camera=(), microphone=(), geolocation=(), payment=()"}
      ]
    }];
  }
};
export default nextConfig;
