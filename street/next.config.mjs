export default {
  turbopack: { root: import.meta.dirname },
  output: "export",
  // Pages for those who build the city end in .dev.tsx and are only there while they work on it.
  pageExtensions: ["tsx", "ts", ...(process.env.NODE_ENV === "development" ? ["dev.tsx"] : [])],
  // The area that somebody works on, for `place.ts`.
  env: { AREA: process.env.AREA ?? "" },
  devIndicators: false,
  poweredByHeader: false,
  images: { unoptimized: true },
};
