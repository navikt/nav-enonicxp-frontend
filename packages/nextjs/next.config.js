const { buildCspHeader } = require('@navikt/nav-dekoratoren-moduler/ssr');
const { DATA, UNSAFE_INLINE, UNSAFE_EVAL, getCSP } = require('csp-header');
const path = require('path');

// Remove dashes from js variable names for classnames generated from CSS-modules
// Enables all CSS-classes to be accessed from javascript with dot-notation
const cssModulesNoDashesInClassnames = (config) => {
    const rules = config.module.rules
        .find((rule) => typeof rule.oneOf === 'object')
        .oneOf.filter((rule) => Array.isArray(rule.use));

    rules.forEach((rule) => {
        rule.use.forEach((moduleLoader) => {
            if (/css-loader([/\\])(cjs|dist|src)/.test(moduleLoader.loader)) {
                if (typeof moduleLoader.options.modules === 'object') {
                    moduleLoader.options.modules = {
                        ...moduleLoader.options.modules,
                        exportLocalsConvention: 'dashesOnly',
                    };
                }
            }
        });
    });
};

// Prevents errors due to client-side imports of server-side only libraries
const resolveNodeLibsClientSide = (config, options) => {
    if (!options.isServer) {
        config.resolve.fallback = {
            buffer: false,
            fs: false,
            process: false,
        };
    }
};

const csp = async () => {
    const prodHost = 'nav.no';
    const prodWithSubdomains = `*.${prodHost}`;

    const appHost = new URL(process.env.APP_ORIGIN).host;
    const adminHost = new URL(process.env.ADMIN_ORIGIN).host;
    const xpHost = new URL(process.env.XP_ORIGIN).host;
    const localDecoratorHosts =
        isLocal && process.env.DECORATOR_URL ? [new URL(process.env.DECORATOR_URL).host] : [];

    const qbrickHosts = [
        'video.qbrick.com',
        'play2.qbrick.com',
        'analytics.qbrick.com',
        'notification.qbrick.com',
        '*.ip-only.net',
        'blob:',
    ];
    const salesforceVideoHost = 'ihb.nav.no';

    // These are used by a Nav-funded research project for accessibility-related feedback
    const tingtunHost = '*.tingtun.no';
    const termerHost = 'termer.no';
    const tiTiHosts = [tingtunHost, termerHost];

    const uxSignalsScriptHost = 'widget.uxsignals.com';
    const skyraScriptHost = '*.skyra.no';
    const uxSignalsApiHost = 'api.uxsignals.com';

    // Filter duplicates, as some origins may be identical, depending on
    // deployment environment
    const internalHosts = [
        prodWithSubdomains,
        ...[appHost, adminHost, xpHost, ...localDecoratorHosts].filter(
            (origin, index, array) => !origin.endsWith(prodHost) && array.indexOf(origin) === index
        ),
    ];

    const envMap = {
        dev1: 'dev',
        dev2: 'beta',
        prod: 'prod',
    };

    const scriptSrc = [...internalHosts, ...tiTiHosts, uxSignalsScriptHost, skyraScriptHost];

    const directives = {
        'default-src': internalHosts,
        'script-src': scriptSrc,
        'script-src-elem': [...scriptSrc, ...qbrickHosts],
        'worker-src': internalHosts,
        'style-src': [...internalHosts, UNSAFE_INLINE],
        'font-src': [...internalHosts, DATA, ...qbrickHosts],
        'img-src': [...internalHosts, DATA, ...qbrickHosts],
        'object-src': [...qbrickHosts],
        'connect-src': [
            ...internalHosts,
            ...qbrickHosts,
            uxSignalsApiHost,
            skyraScriptHost,
            'wss://notification.qbrick.com',
            '*.dna.contentdelivery.net',
        ],
        'media-src': [...qbrickHosts, salesforceVideoHost, '*.dna.contentdelivery.net'],
    };

    if (process.env.NODE_ENV === 'development') {
        directives['default-src'].push('ws:');
        directives['connect-src'].push('ws:');
        directives['script-src'].push(UNSAFE_INLINE, UNSAFE_EVAL);

        if (isLocal) {
            const decoratorViteOrigin = 'http://localhost:5173';
            directives['script-src'].push(decoratorViteOrigin);
            directives['script-src-elem'].push(decoratorViteOrigin, UNSAFE_INLINE);
            directives['connect-src'].push(decoratorViteOrigin);
        }
    }

    // The decorator fallback drops the frontend's script allowlist, breaking inline preview.
    if (isLocal) {
        return getCSP({ directives });
    }

    return buildCspHeader(directives, {
        env: envMap[process.env.ENV],
        localUrl: process.env.DECORATOR_URL,
    });
};

const isFailover = process.env.IS_FAILOVER_INSTANCE === 'true';
const isLocal = process.env.ENV === 'localhost';

const corsHeaders = [
    {
        key: 'Access-Control-Allow-Origin',
        value: isFailover ? process.env.APP_ORIGIN : process.env.ADMIN_ORIGIN,
    },
    {
        key: 'Access-Control-Allow-Methods',
        value: 'GET, OPTIONS',
    },
    {
        // Next.js pages-router data requests send a custom "x-nextjs-data" header,
        // which triggers a CORS preflight. These must be allowed for cross-origin
        // navigation to work (e.g. XP Content Studio preview fetching _next/data).
        key: 'Access-Control-Allow-Headers',
        value: 'x-nextjs-data, purpose, x-middleware-prefetch',
    },
    {
        key: 'Access-Control-Max-Age',
        value: '1800',
    },
];

console.log(
    `Env: ${process.env.ENV} - Node env: ${process.env.NODE_ENV} - Is failover instance? ${isFailover}`
);

const config = {
    staticPageGenerationTimeout: 180,
    ...(!isFailover && {
        cacheHandler: path.resolve(__dirname, '../server/.dist', 'page-cache-handler.cjs'),
        cacheMaxMemorySize: 0,
    }),
    experimental: {
        optimizePackageImports: [
            '@navikt/ds-react',
            '@navikt/aksel-icons',
            '@navikt/nav-office-reception-info',
        ],
        scrollRestoration: true,
    },
    transpilePackages: [
        '@navikt/aksel-icons',
        '@navikt/ds-react',
        '@navikt/nav-office-reception-info',
        '@navikt/next-logger',
        '@navikt/pino-logger',
    ],
    productionBrowserSourceMaps: true,
    distDir: isFailover && isLocal ? '.next-static' : '.next',
    assetPrefix: process.env.ASSET_PREFIX,
    env: {
        ENV: process.env.ENV,
        APP_ORIGIN: process.env.APP_ORIGIN,
        SEARCH_URL: process.env.SEARCH_URL,
        XP_ORIGIN: process.env.XP_ORIGIN,
        ADMIN_ORIGIN: process.env.ADMIN_ORIGIN,
        FAILOVER_ORIGIN: process.env.FAILOVER_ORIGIN,
        IS_FAILOVER_INSTANCE: process.env.IS_FAILOVER_INSTANCE,
        INNLOGGINGSSTATUS_URL: process.env.INNLOGGINGSSTATUS_URL,
        DECORATOR_URL: process.env.DECORATOR_URL,
    },
    generateBuildId: async () => {
        if (!process.env.GIT_HASH) {
            console.error('GIT_HASH environment variable is not set.');
            return 'unknown';
        }
        // Return the first 12 characters of the GIT_HASH as 40 characters is overkillingly long for buildId
        return process.env.GIT_HASH?.slice(0, 12);
    },
    images: {
        qualities: [75, 90],
        minimumCacheTTL: isFailover ? 3600 * 24 * 365 : 3600 * 24,
        dangerouslyAllowSVG: true,
        dangerouslyAllowLocalIP: isLocal,
        remotePatterns: [
            process.env.APP_ORIGIN,
            process.env.XP_ORIGIN,
            process.env.ADMIN_ORIGIN,
            process.env.FAILOVER_ORIGIN,
        ].map((origin) => {
            const url = new URL(origin);
            return {
                protocol: url.protocol.replace(':', ''),
                hostname: url.hostname,
                port: url.port,
            };
        }),
        deviceSizes: [480, 768, 1024, 1440],
        imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    },
    webpack: (config, options) => {
        cssModulesNoDashesInClassnames(config);
        resolveNodeLibsClientSide(config, options);

        const { webpack, buildId } = options;

        config.plugins.push(
            new webpack.DefinePlugin({
                'process.env.BUILD_ID': JSON.stringify(buildId),
            })
        );

        return config;
    },
    sassOptions: {
        silenceDeprecations: ['legacy-js-api'],
    },
    redirects: async () => [
        {
            source: '/forsiden',
            destination: '/',
            permanent: false,
        },
        {
            source: '/www.nav.no',
            destination: '/',
            permanent: false,
        },
        {
            source: '/www.nav.no/:path*',
            destination: '/:path*',
            permanent: false,
        },
        {
            source: '/Global%20Utlogging',
            destination: '/global-utlogging',
            permanent: true,
        },
        // Redirects from an old invalid link which must be resolved for the time being
        {
            source: '/no/nav-og-samfunn/samarbeid/for-kommunen/digisos/til-kommuner-som-onsker-a-ta-i-bruk-digital-soknad-om-okonomisk-sosialhjelp/_/attachment/download/ec690be3-b949-4945-9e73-e7fd7437fc94(:)91ebdeaf85cd092e2c96f4ecc82d5bf88b1838b3/handbok-for-innforing-av-digital-soknad---oppdatert-25.05.2020.pdf',
            destination: `${process.env.APP_ORIGIN}/no/nav-og-samfunn/samarbeid/for-kommunen/digisos/til-kommuner-som-onsker-a-ta-i-bruk-digital-soknad-om-okonomisk-sosialhjelp/Håndbok for innføring av digital søknad %2800B%29 12.12.19.pdf`,
            permanent: false,
        },
        // Note: /_/* redirects are handled in server.ts AFTER security validation
        // This ensures path validation middleware runs before redirecting to XP backend
    ],
    rewrites: async () => [
        {
            source: '/sitemap.xml',
            destination: '/api/sitemap',
        },
        {
            source: '/rss',
            destination: '/api/rss',
        },
        // The historic url for RSS
        {
            source: '/no/rss',
            destination: '/api/rss',
        },
        // Send some very common invalid requests directly to 404
        {
            source: '/autodiscover/autodiscover.xml',
            destination: '/404',
        },
        {
            source: '/Forsiden/driftsmelding',
            destination: '/404',
        },
        {
            source: '/_public/beta.nav.no/:path*',
            destination: '/404',
        },
        {
            source: '/frontendlogger/:path*',
            destination: '/404',
        },
        {
            source: '/feilside',
            destination: '/404',
        },
        ...(isLocal
            ? [
                  {
                      source: '/admin/site/preview/default/draft/:path*',
                      destination: 'http://localhost:8080/admin/site/preview/default/draft/:path*',
                  },
              ]
            : []),
    ],
    headers: async () => [
        {
            source: '/:path*',
            headers: [
                {
                    key: 'app-name',
                    value: 'nav-enonicxp-frontend',
                },
            ],
        },
        {
            source: '/_next/(.*)',
            headers: corsHeaders,
        },
        {
            source: '/api/jsonCache',
            headers: corsHeaders,
        },
        {
            source: '/:path*',
            headers: [
                {
                    key: 'Content-Security-Policy',
                    value: await csp(),
                },
            ],
        },
        {
            source: '/:all*\\.(svg|png|ico|webmanifest)',
            headers: [
                {
                    key: 'Cache-Control',
                    value: 'public, max-age=86400, immutable',
                },
            ],
        },
    ],
};

module.exports =
    process.env.ANALYZE_BUNDLE === 'true'
        ? require('@next/bundle-analyzer')({ enabled: true })(config)
        : config;
