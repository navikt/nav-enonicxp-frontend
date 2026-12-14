import { createHash, randomUUID } from 'node:crypto';
import { warn } from 'node:console';
import {
    existsSync,
    mkdirSync,
    readFileSync,
    readdirSync,
    renameSync,
    rmSync,
    statSync,
    writeFileSync,
} from 'node:fs';
import { basename, join } from 'node:path';
import { normalizePagePath } from 'next/dist/shared/lib/page-path/normalize-page-path.js';

type BuildResult = {
    code: number | null;
    signal: string | null;
};

type ReportOptions = {
    reportDir: string;
    distDir: string;
    environment: string | undefined;
    durationMs: number | undefined;
    startedAt: number;
    result: BuildResult;
};

export type FailoverBuildReport = {
    environment: string;
    durationMs: number | undefined;
    result: BuildResult;
    completeness: 'complete' | 'partial' | 'unavailable';
    requestedEntries?: number;
    uniquePaths?: number;
    duplicatePaths?: number;
    generated?: number;
    redirects?: number;
    notFound?: number;
    failedFetches: string[];
    unaccounted?: string[];
    missingOutput?: string[];
    warnings: string[];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const isStringArray = (value: unknown): value is string[] =>
    Array.isArray(value) && value.every((entry) => typeof entry === 'string');

const readJson = (filename: string): unknown => {
    try {
        return JSON.parse(readFileSync(filename, 'utf8'));
    } catch {
        throw new Error(`Could not read valid JSON from ${basename(filename)}`);
    }
};

export const getFailoverBuildDistDir = () =>
    join(
        process.cwd(),
        process.env.IS_FAILOVER_INSTANCE === 'true' && process.env.ENV === 'localhost'
            ? '.next-static'
            : '.next'
    );

export const getFailoverBuildReportDir = () =>
    process.env.FAILOVER_BUILD_REPORT_DIR ||
    (process.env.IS_FAILOVER_INSTANCE === 'true' && process.env.FAILOVER_BUILD_REPORT === 'true'
        ? join(getFailoverBuildDistDir(), 'failover-build-report')
        : undefined);

const writeEvidence = (filename: string, value: unknown) => {
    const reportDir = getFailoverBuildReportDir();
    if (!reportDir || (!process.env.FAILOVER_BUILD_REPORT_DIR && !existsSync(reportDir))) {
        return;
    }

    try {
        const temporaryFile = join(reportDir, `${filename}.${randomUUID()}.tmp`);
        writeFileSync(temporaryFile, JSON.stringify(value));
        renameSync(temporaryFile, join(reportDir, filename));
    } catch {
        const message = `Failover build reporting: could not record ${filename}`;
        warn(message);
        try {
            writeFileSync(join(reportDir, `warning-${randomUUID()}.json`), JSON.stringify(message));
        } catch {
            warn('Failover build reporting: incomplete evidence could not be recorded');
        }
    }
};

export const recordFailoverRequestedPaths = (paths: string[]) => {
    const reportDir = getFailoverBuildReportDir();
    if (reportDir && !process.env.FAILOVER_BUILD_REPORT_DIR) {
        try {
            rmSync(reportDir, { recursive: true, force: true });
            mkdirSync(reportDir, { recursive: true });
        } catch {
            warn('Failover build reporting: could not initialize build evidence');
            return;
        }
    }
    writeEvidence('requested.json', paths);
};

export const recordFailoverFetchFailure = (routerQuery: string | string[] | undefined) => {
    const segments = Array.isArray(routerQuery) ? routerQuery : routerQuery ? [routerQuery] : [];
    const path = `/${segments.map(encodeURIComponent).join('/')}`;
    const hash = createHash('sha256').update(path).digest('hex');
    writeEvidence(`failure-${hash}.json`, path);
};

const normalizeRequestedPath = (path: string) =>
    // Match Next.js's string getStaticPaths normalization, including encoded delimiters.
    (path === '/' ? path : path.replace(/\/$/, ''))
        .split('/')
        .map((segment) =>
            decodeURIComponent(segment).replace(/([/#?\\]|%(2f|23|3f|5c))/gi, encodeURIComponent)
        )
        .join('/');

export const readFailoverBuildTiming = (reportDir: string, distDir: string) => {
    const startedAt = statSync(join(reportDir, 'requested.json')).mtimeMs;
    try {
        const events: unknown[] = readFileSync(join(distDir, 'trace'), 'utf8')
            .split('\n')
            .filter((line) => line.trim())
            .flatMap((line) => {
                const batch: unknown = JSON.parse(line);
                if (!Array.isArray(batch)) {
                    throw new Error('Unsupported Next.js trace format');
                }
                return batch;
            });
        for (const event of events.reverse()) {
            if (
                isRecord(event) &&
                event.name === 'next-build' &&
                typeof event.duration === 'number' &&
                Number.isFinite(event.duration) &&
                event.duration >= 0 &&
                typeof event.startTime === 'number' &&
                Number.isFinite(event.startTime) &&
                event.startTime <= startedAt &&
                event.startTime + event.duration / 1000 >= startedAt
            ) {
                return { startedAt, durationMs: event.duration / 1000 };
            }
        }
        warn('Failover build reporting: a matching Next.js build duration is unavailable');
    } catch {
        warn('Failover build reporting: could not read Next.js build timing');
    }
    return { startedAt, durationMs: undefined };
};

export const createFailoverBuildReport = ({
    reportDir,
    distDir,
    environment,
    durationMs,
    startedAt,
    result,
}: ReportOptions): FailoverBuildReport => {
    const report: FailoverBuildReport = {
        environment: environment || 'unknown',
        durationMs,
        result,
        completeness: 'partial',
        failedFetches: [],
        warnings: [],
    };
    if (durationMs === undefined) {
        report.warnings.push('Next.js build duration is unavailable.');
    }

    const evidenceWarnings = readdirSync(reportDir)
        .filter((filename) => /^warning-[a-f0-9-]+\.json$/.test(filename))
        .map((filename) => readJson(join(reportDir, filename)));
    if (!isStringArray(evidenceWarnings)) {
        throw new Error('Invalid reporting-warning evidence');
    }
    report.warnings.push(...new Set(evidenceWarnings));

    const failures = readdirSync(reportDir)
        .filter((filename) => /^failure-[a-f0-9]+\.json$/.test(filename))
        .map((filename) => readJson(join(reportDir, filename)));
    if (!isStringArray(failures)) {
        throw new Error('Invalid fetch-failure evidence');
    }
    report.failedFetches = [...new Set(failures.map(normalizeRequestedPath))].sort();
    if (report.failedFetches.length) {
        report.warnings.push('Page fetch failures were caught during prerendering.');
    }

    const requestedFile = join(reportDir, 'requested.json');
    if (!existsSync(requestedFile)) {
        report.warnings.push('Requested path evidence is unavailable.');
        return report;
    }
    const requested = readJson(requestedFile);
    if (!isStringArray(requested)) {
        throw new Error('Invalid requested path evidence');
    }

    const paths = [...new Set(requested.map(normalizeRequestedPath))];
    report.requestedEntries = requested.length;
    report.uniquePaths = paths.length;
    report.duplicatePaths = requested.length - paths.length;
    if (!paths.length) {
        report.warnings.push('No paths were requested.');
    }

    if (result.code !== 0 || result.signal) {
        report.warnings.push('Build failed; generated output was not assessed.');
        return report;
    }

    const manifestFile = join(distDir, 'prerender-manifest.json');
    if (!existsSync(manifestFile) || statSync(manifestFile).mtimeMs < startedAt) {
        report.warnings.push('A fresh prerender manifest is unavailable.');
        return report;
    }
    const manifest = readJson(manifestFile);
    if (
        !isRecord(manifest) ||
        manifest.version !== 4 ||
        !isRecord(manifest.routes) ||
        !isStringArray(manifest.notFoundRoutes)
    ) {
        throw new Error('Unsupported prerender manifest format');
    }
    const notFound = new Set(manifest.notFoundRoutes);
    report.generated = 0;
    report.redirects = 0;
    report.notFound = 0;
    report.unaccounted = [];
    report.missingOutput = [];

    for (const path of paths) {
        if (notFound.has(path)) {
            report.notFound++;
            continue;
        }
        const route = manifest.routes[path];
        if (!isRecord(route) || route.srcRoute !== '/[[...pathRouter]]') {
            report.unaccounted.push(path);
            continue;
        }

        const filename = normalizePagePath(path).slice(1);
        const htmlFile = join(distDir, 'server', 'pages', `${filename}.html`);
        const dataFile = join(distDir, 'server', 'pages', `${filename}.json`);
        if (
            !existsSync(htmlFile) ||
            !existsSync(dataFile) ||
            !statSync(htmlFile).isFile() ||
            !statSync(dataFile).isFile()
        ) {
            report.missingOutput.push(path);
            continue;
        }
        let data: unknown;
        try {
            data = readJson(dataFile);
        } catch {
            report.missingOutput.push(path);
            report.warnings.push(`Unreadable page data for ${path}`);
            continue;
        }
        if (!isRecord(data) || !isRecord(data.pageProps)) {
            report.missingOutput.push(path);
            report.warnings.push(`Invalid page data for ${path}`);
            continue;
        }
        if (typeof data.pageProps.__N_REDIRECT === 'string') {
            report.redirects++;
        } else if (statSync(htmlFile).size === 0) {
            report.missingOutput.push(path);
        } else {
            report.generated++;
        }
    }

    report.unaccounted.sort();
    report.missingOutput.sort();
    report.completeness =
        report.unaccounted.length ||
        report.missingOutput.length ||
        report.failedFetches.length ||
        report.warnings.length ||
        !paths.length
            ? 'partial'
            : 'complete';
    return report;
};

export const unavailableFailoverBuildReport = (
    environment: string | undefined,
    durationMs: number | undefined,
    result: BuildResult
): FailoverBuildReport => ({
    environment: environment || 'unknown',
    durationMs,
    result,
    completeness: 'unavailable',
    failedFetches: [],
    warnings: ['Report evidence could not be assessed; counts are unavailable.'],
});

export const formatFailoverBuildReport = (report: FailoverBuildReport): string => {
    const displayText = (value: string) =>
        value
            .replace(
                /\p{Cc}/gu,
                (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`
            )
            .slice(0, 200);
    const count = (value: number | undefined) => value ?? 'unavailable';
    const duration =
        report.durationMs === undefined
            ? 'unavailable'
            : `${(report.durationMs / 1000).toFixed(1)}s`;
    const result = report.result.signal
        ? `interrupted (${report.result.signal})`
        : report.result.code === 0
          ? 'succeeded (exit 0)'
          : `failed (exit ${report.result.code})`;
    const lines = [
        `Failover build report (${displayText(report.environment)})`,
        `Next.js build: ${result}; duration: ${duration}`,
        `Output assessment: ${report.completeness}`,
        `Requested paths: ${count(report.requestedEntries)} entries; ${count(report.uniquePaths)} unique; ${count(report.duplicatePaths)} duplicates`,
        `Verified content: ${count(report.generated)}; redirects: ${count(report.redirects)}; not found: ${count(report.notFound)}`,
        `Unaccounted paths: ${count(report.unaccounted?.length)}; missing static output: ${count(report.missingOutput?.length)}`,
        `Recorded fetch failures (overlap with outcomes): ${report.completeness === 'unavailable' ? 'unavailable' : report.failedFetches.length}`,
    ];

    for (const [label, paths] of [
        ['Fetch failures', report.failedFetches],
        ['Unaccounted paths', report.unaccounted],
        ['Missing output', report.missingOutput],
    ] as const) {
        if (paths?.length) {
            lines.push(
                `${label} sample: ${paths.slice(0, 5).map(displayText).join(', ')}${paths.length > 5 ? ` (${paths.length - 5} more)` : ''}`
            );
        }
    }
    lines.push(...report.warnings.slice(0, 5).map((warning) => `Warning: ${displayText(warning)}`));
    if (report.warnings.length > 5) {
        lines.push(`Warnings omitted: ${report.warnings.length - 5}`);
    }
    lines.push('Duration excludes server build, dependency installation, image upload and deploy.');
    lines.push('This report assesses build output, not deployed-site health.');
    return lines.join('\n');
};

export const formatFailoverBuildSummary = (report: FailoverBuildReport): string =>
    `\n## Failover build report\n\n<pre>${formatFailoverBuildReport(report)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')}</pre>\n`;
