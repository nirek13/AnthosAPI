/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (config, { isServer }) => {
    // Fix for @xenova/transformers in browser
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        path: false,
        crypto: false,
      };
    }

    // Exclude onnxruntime-node from webpack bundling
    config.externals = config.externals || [];
    config.externals.push({
      'onnxruntime-node': 'commonjs onnxruntime-node',
      'onnxruntime-web': 'commonjs onnxruntime-web'
    });

    // Configure module rules for .node files
    config.module.rules.push({
      test: /\.node$/,
      use: 'ignore-loader'
    });

    return config;
  },
  experimental: {
    serverComponentsExternalPackages: ['@xenova/transformers']
  }
};

module.exports = nextConfig;