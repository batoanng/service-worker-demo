import createBundleAnalyzer from '@next/bundle-analyzer';
import { fileURLToPath } from 'node:url';

const withBundleAnalyzer = createBundleAnalyzer({
  enabled: process.env.ANALYZE === 'true',
});

/** @type {import('next').NextConfig} */
const config = {
  outputFileTracingRoot: fileURLToPath(new URL('./', import.meta.url)),
  reactStrictMode: true,
};

export default withBundleAnalyzer(config);
