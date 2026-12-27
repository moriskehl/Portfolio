import type { NextConfig } from "next";

const nextConfig: NextConfig = {
    output: "export",
    basePath: "/demo/schluesselerlebnis",
    // erlebnis/1/index.html instead of erlebnis/1.html, so a reload works on a plain web server
    trailingSlash: true,
    images: { unoptimized: true },
};

export default nextConfig;
