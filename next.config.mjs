import createBundleAnalyzer from '@next/bundle-analyzer';
import { fileURLToPath } from 'node:url';

const withBundleAnalyzer = createBundleAnalyzer({
  enabled: process.env.ANALYZE === 'true',
});

const basePath = process.env.PAGES_BASE_PATH || '';

/** @type {import('next').NextConfig} */
const config = {
  basePath,
  output: 'export',
  outputFileTracingRoot: fileURLToPath(new URL('./', import.meta.url)),
  reactStrictMode: true,
};

export default withBundleAnalyzer(config);
