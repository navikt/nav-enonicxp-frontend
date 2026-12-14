import { spawn } from 'node:child_process';
import { error as logError, log, warn } from 'node:console';
import { appendFileSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import {
    createFailoverBuildReport,
    formatFailoverBuildReport,
    formatFailoverBuildSummary,
    getFailoverBuildDistDir,
    getFailoverBuildReportDir,
    readFailoverBuildTiming,
    unavailableFailoverBuildReport,
} from './src/utils/failover-build-report.ts';

const require = createRequire(import.meta.url);
const nextRequire = createRequire(require.resolve('next/package.json'));
const { loadEnvConfig } = nextRequire('@next/env');

const publishReport = (report, reportDir) => {
    log(`\n${formatFailoverBuildReport(report)}\n`);
    if (process.env.GITHUB_STEP_SUMMARY) {
        try {
            appendFileSync(process.env.GITHUB_STEP_SUMMARY, formatFailoverBuildSummary(report));
        } catch {
            warn('Failover build reporting: could not write Actions summary');
        }
    }
    if (reportDir) {
        try {
            rmSync(reportDir, { recursive: true, force: true });
        } catch {
            warn('Failover build reporting: could not remove temporary evidence');
        }
    }
};

export const reportCompletedBuild = () => {
    loadEnvConfig(process.cwd(), false);
    if (process.env.IS_FAILOVER_INSTANCE !== 'true') {
        logError('Failover build reporting is only available for failover builds');
        return;
    }
    const reportDir = getFailoverBuildReportDir();
    const distDir = getFailoverBuildDistDir();
    const result = { code: 0, signal: null };
    let report;
    try {
        if (!reportDir) {
            throw new Error('Failover build evidence is not enabled');
        }
        const timing = readFailoverBuildTiming(reportDir, distDir);
        report = createFailoverBuildReport({
            reportDir,
            distDir,
            environment: process.env.ENV,
            ...timing,
            result,
        });
    } catch (error) {
        warn(`Failover build reporting: ${error.message}`);
        report = unavailableFailoverBuildReport(process.env.ENV, undefined, result);
    }
    const ownedReportDir = process.env.FAILOVER_BUILD_REPORT_DIR ? undefined : reportDir;
    publishReport(report, ownedReportDir);
};

export const runBuild = (nextCli = require.resolve('next/dist/bin/next')) => {
    loadEnvConfig(process.cwd(), false);
    const isFailover = process.env.IS_FAILOVER_INSTANCE === 'true';
    const environment = process.env.ENV;
    let reportDir;
    if (isFailover) {
        try {
            reportDir = mkdtempSync(join(tmpdir(), 'nav-failover-build-report-'));
        } catch {
            warn('Failover build reporting: could not create temporary evidence directory');
        }
    }
    const distDir = getFailoverBuildDistDir();
    const startedAt = Date.now();
    const start = performance.now();

    return new Promise((resolve) => {
        const child = spawn(
            process.execPath,
            [nextCli, 'build', '--webpack', ...process.argv.slice(2)],
            {
                stdio: 'inherit',
                env: {
                    ...process.env,
                    ...(reportDir ? { FAILOVER_BUILD_REPORT_DIR: reportDir } : {}),
                },
            }
        );
        const forwardSignal = (signal) => child.kill(signal);
        const onInterrupt = () => forwardSignal('SIGINT');
        const onTerminate = () => forwardSignal('SIGTERM');
        process.on('SIGINT', onInterrupt);
        process.on('SIGTERM', onTerminate);
        let spawnFailed = false;
        child.on('error', (error) => {
            spawnFailed = true;
            logError(`Could not start Next.js build: ${error.message}`);
        });
        child.on('close', (code, signal) => {
            process.removeListener('SIGINT', onInterrupt);
            process.removeListener('SIGTERM', onTerminate);
            const result = { code: spawnFailed ? 1 : code, signal };
            if (isFailover) {
                const durationMs = performance.now() - start;
                let report;
                try {
                    if (!reportDir) {
                        throw new Error('Temporary evidence directory is unavailable');
                    }
                    report = createFailoverBuildReport({
                        reportDir,
                        distDir,
                        environment,
                        durationMs,
                        startedAt,
                        result,
                    });
                } catch (error) {
                    warn(`Failover build reporting: ${error.message}`);
                    report = unavailableFailoverBuildReport(environment, durationMs, result);
                }
                publishReport(report, reportDir);
            }
            resolve(result);
        });
    });
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    if (process.argv[2] === '--report-only') {
        reportCompletedBuild();
    } else {
        const { code, signal } = await runBuild();
        if (signal) {
            process.kill(process.pid, signal);
        } else {
            process.exitCode = code ?? 1;
        }
    }
}
