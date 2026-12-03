/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  /** Allow any origin to load fonts and other static assets (mirror/cloaker domains). */
  async headers() {
    return [
      {
        source: "/_next/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
        ],
      },
      {
        source: "/esquizz/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
        ],
      },
    ];
  },
};

export default nextConfig;
