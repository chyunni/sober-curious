import type { NextConfig } from "next";
import { existsSync } from "node:fs";

const nextConfig: NextConfig = {
  agentRules: false,
  // 분석 화면이 포함된 빌드에서만 파트너센터 링크를 활성화한다.
  env: {
    HAS_NIGHT_ANALYSIS: String(existsSync("app/analysis/page.tsx")),
  },
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
