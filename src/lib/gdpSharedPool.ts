
import 'server-only';

import mysql from 'mysql2/promise';
import type { PoolOptions } from 'mysql2';

import { createHash } from 'node:crypto';

// GDP_DATABASE_STABILITY_V10

type SharedRegistry = Map<string, mysql.Pool>;

const sharedGlobal = globalThis as typeof globalThis & {

    __gdpSharedMysqlPoolsV10?: SharedRegistry;
};

const registry =
    sharedGlobal.__gdpSharedMysqlPoolsV10 ??
    new Map<string, mysql.Pool>();

sharedGlobal.__gdpSharedMysqlPoolsV10 =
    registry;

function stableValue(value: unknown): unknown {

    if (Array.isArray(value)) {

        return value.map(stableValue);
    }

    if (
        value &&
        typeof value === 'object' &&
        Object.getPrototypeOf(value) === Object.prototype
    ) {

        return Object.fromEntries(

            Object.entries(
                value as Record<string, unknown>
            )

            .sort(
                ([a],[b]) => a.localeCompare(b)
            )

            .map(
                ([key,item]) =>
                    [key,stableValue(item)]
            )
        );
    }

    return value;
}

export function getGdpSharedPool(
    options: PoolOptions
): mysql.Pool {

    const config: PoolOptions = {

        ...options,

        host: options.host || 'localhost',

        port: Number(options.port || 3306),

        waitForConnections: true,

        connectionLimit: 5,

        maxIdle: 2,

        idleTimeout: 60000,

        queueLimit: 100,

        connectTimeout:
            options.connectTimeout || 10000,

        enableKeepAlive: true,

        keepAliveInitialDelay: 10000
    };

    const key = createHash('sha256')

        .update(
            JSON.stringify(
                stableValue(config)
            )
        )

        .digest('hex');

    const existing = registry.get(key);

    if (existing) {

        return existing;
    }

    const pool = mysql.createPool(config);

    registry.set(key,pool);

    console.info(

        '[GDP DB] Pool partage cree. ' +

        'Nombre de pools : '+registry.size
    );

    return pool;
}
