import type { NextConfig } from "next";
import createNextIntlPlugin from 'next-intl/plugin';
import { loadEnvConfig } from '@next/env';
import path from 'path';

// The monorepo root .env is the shared configuration source.
loadEnvConfig(path.resolve(__dirname, '..'));

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const nextConfig: NextConfig = {
  turbopack: { root: path.resolve(__dirname, '..') },
};

export default withNextIntl(nextConfig);
