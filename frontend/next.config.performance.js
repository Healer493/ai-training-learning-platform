/** @type {import('next').NextConfig} */
const nextConfig = {
  // 实验性功能
  experimental: {
    // 启用App Router
    appDir: true,
    // 优化包导入
    optimizePackageImports: [
      'lucide-react',
      'recharts',
      'date-fns',
      'clsx',
      'tailwind-merge'
    ],
    // 启用滚动恢复
    scrollRestoration: true,
    // 启用服务器组件
    serverComponentsExternalPackages: ['@prisma/client'],
    // 启用优化器
    optimizeCss: true,
    // 启用增量缓存
    incrementalCacheHandlerPath: require.resolve('./cache-handler.js')
  },

  // 图片优化配置
  images: {
    // 允许的图片域名
    domains: [
      'localhost',
      'res.cloudinary.com',
      'cdn.example.com',
      'images.unsplash.com'
    ],
    // 支持的图片格式
    formats: ['image/webp', 'image/avif'],
    // 设备尺寸优化
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    // 图片尺寸
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    // 图片质量
    quality: 85,
    // 启用占位符
    placeholderBlur: true,
    // 最小缓存时间（秒）
    minimumCacheTTL: 60,
    // 危险ously允许所有图片域名（开发环境）
    dangerouslyAllowSVG: false,
    // 内容安全策略
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;"
  },

  // 压缩配置
  compress: true,
  // 启用gzip压缩
  poweredByHeader: false,

  // 环境变量
  env: {
    NEXTAUTH_SECRET: process.env.NEXTAUTH_SECRET,
    NEXTAUTH_URL: process.env.NEXTAUTH_URL,
    CUSTOM_KEY: process.env.CUSTOM_KEY
  },

  // 重定向规则
  async redirects() {
    return [
      {
        source: '/',
        destination: '/dashboard',
        permanent: false,
      },
      // 性能优化重定向
      {
        source: '/home',
        destination: '/dashboard',
        permanent: true,
      },
      // API版本重定向
      {
        source: '/api/v1/:path*',
        destination: '/api/:path*',
        permanent: true,
      }
    ];
  },

  // URL重写规则
  async rewrites() {
    return [
      // API代理
      {
        source: '/api/:path*',
        destination: `${process.env.API_BASE_URL}/api/:path*`,
      },
      // 静态资源CDN
      {
        source: '/static/:path*',
        destination: `${process.env.CDN_URL}/static/:path*`,
      }
    ];
  },

  // 头部配置
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          // 安全头
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on'
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block'
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN'
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff'
          },
          // 性能优化头
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on'
          },
          {
            key: 'Preconnect',
            value: 'https://fonts.gstatic.com'
          }
        ]
      },
      // 静态资源缓存
      {
        source: '/_next/static/(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable'
          }
        ]
      },
      // 图片缓存
      {
        source: '/_next/image(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, must-revalidate'
          }
        ]
      },
      // API缓存
      {
        source: '/api/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=300, s-maxage=300'
          }
        ]
      }
    ];
  },

  // Webpack配置优化
  webpack: (config, { buildId, dev, isServer, defaultLoaders, webpack }) => {
    // 生产环境优化
    if (!dev && !isServer) {
      // 代码分割优化
      config.optimization.splitChunks = {
        chunks: 'all',
        cacheGroups: {
          // 第三方库分组
          vendor: {
            test: /[\\/]node_modules[\\/]/,
            name: 'vendors',
            chunks: 'all',
            priority: 10,
            enforce: true
          },
          // React相关
          react: {
            test: /[\\/]node_modules[\\/](react|react-dom)[\\/]/,
            name: 'react-vendor',
            chunks: 'all',
            priority: 20
          },
          // UI库
          ui: {
            test: /[\\/]node_modules[\\/](lucide-react|recharts|date-fns)[\\/]/,
            name: 'ui-vendor',
            chunks: 'all',
            priority: 15
          },
          // 工具库
          utils: {
            test: /[\\/]node_modules[\\/](axios|clsx|tailwind-merge)[\\/]/,
            name: 'utils-vendor',
            chunks: 'all',
            priority: 5
          },
          // 公共模块
          common: {
            name: 'common',
            minChunks: 2,
            chunks: 'all',
            priority: 1,
            reuseExistingChunk: true
          }
        }
      };

      // Tree shaking优化
      config.optimization.usedExports = true;
      config.optimization.sideEffects = false;

      // 压缩优化
      config.optimization.minimize = true;
      config.optimization.minimizer = [
        ...config.optimization.minimizer,
        new webpack.optimize.AggressiveMergingPlugin()
      ];
    }

    // 解析优化
    config.resolve.alias = {
      ...config.resolve.alias,
      '@': require('path').resolve(__dirname, 'src'),
      '@/components': require('path').resolve(__dirname, 'src/components'),
      '@/lib': require('path').resolve(__dirname, 'src/lib'),
      '@/utils': require('path').resolve(__dirname, 'src/utils'),
      '@/hooks': require('path').resolve(__dirname, 'src/hooks'),
      '@/store': require('path').resolve(__dirname, 'src/store'),
      '@/types': require('path').resolve(__dirname, 'src/types')
    };

    // 模块解析优化
    config.resolve.extensions = ['.tsx', '.ts', '.jsx', '.js', '.json', '.mjs'];
    config.resolve.modules = ['node_modules', 'src'];

    // 加载器优化
    config.module.rules = config.module.rules.map(rule => {
      // 图片加载器优化
      if (rule.test && rule.test.test && rule.test.test('.png')) {
        rule.use = rule.use.map(loader => {
          if (loader.loader && loader.loader.includes('image-loader')) {
            loader.options = {
              ...loader.options,
              quality: 85,
              progressive: true,
              optimizationLevel: 7
            };
          }
          return loader;
        });
      }
      return rule;
    });

    // 忽略某些模块以减小包体积
    config.plugins.push(
      new webpack.IgnorePlugin({
        resourceRegExp: /^\.\/locale$/,
        contextRegExp: /moment$/
      })
    );

    // 开发环境性能优化
    if (dev) {
      config.devtool = 'eval-cheap-module-source-map';
    }

    return config;
  },

  // 输出配置
  output: 'standalone',

  // 生成源码映射
  productionBrowserSourceMaps: false,

  // 构建配置
  swcMinify: true,

  // 分析配置
  analyzeBundle: process.env.ANALYZE === 'true',

  // 实验性特性
  experimental: {
    // 启用服务器组件
    serverComponentsExternalPackages: ['@prisma/client'],
    // 优化导入
    optimizePackageImports: [
      'lucide-react',
      'recharts',
      'date-fns',
      'clsx',
      'tailwind-merge'
    ],
    // 启用增量缓存
    incrementalCacheHandlerPath: require.resolve('./cache-handler.js'),
    // 启用优化器
    optimizeCss: true
  }
};

module.exports = nextConfig;