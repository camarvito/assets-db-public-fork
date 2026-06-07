import type { NextConfig } from 'next';

const config: NextConfig = {
  transpilePackages: ['@assets-db/shared'],
  // Permite que imports relativos com extensão `.js` no pacote shared
  // (necessários para o moduleResolution NodeNext usado pela API) resolvam
  // para os arquivos `.ts`/`.tsx` correspondentes no bundler do Next.
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      ...(webpackConfig.resolve.extensionAlias ?? {}),
      '.js': ['.ts', '.tsx', '.js'],
    };
    return webpackConfig;
  },
};

export default config;
