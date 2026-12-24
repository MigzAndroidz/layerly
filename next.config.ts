import type { NextConfig } from "next";
import { version } from "./package.json";

const config: NextConfig = {
  env: { NEXT_PUBLIC_APP_VERSION: version },
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  devIndicators: false,
};

export default config;
