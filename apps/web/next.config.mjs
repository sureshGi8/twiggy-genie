/** Proxying /api keeps the session cookie same-origin across Vercel and Render. */
export default {
  compress: false, // compression would buffer the chat stream
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${process.env.API_URL ?? "http://localhost:4000"}/api/:path*` }];
  },
};
