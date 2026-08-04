import type { NextConfig } from "next";

const repositoryName = process.env.GITHUB_REPOSITORY?.split("/")[1];
const isGitHubPages = process.env.GITHUB_ACTIONS === "true" && Boolean(repositoryName);

const nextConfig: NextConfig = {
  agentRules: false,
  output: "export",
  trailingSlash: true,
  reactStrictMode: true,
  basePath: isGitHubPages ? `/${repositoryName}` : "",
  images: { unoptimized: true },
};

export default nextConfig;
