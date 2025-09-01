import { PublicKey } from '@solana/web3.js';
import dotenv from 'dotenv';
import { DexType } from './interfaces';

dotenv.config();

// Environment variables with validation
const getRequiredEnvVar = (name: string): string => {
    const value = process.env[name];
    if (!value) {
        throw new Error(`Missing required environment variable: ${name}`);
    }
    return value;
};

const getOptionalEnvVar = (name: string, defaultValue: string): string => {
    return process.env[name] || defaultValue;
};

// Configuration constants
export const RPC_URL = getRequiredEnvVar('HELIUS_RPC_URL') || 'https://api.mainnet-beta.solana.com';
export const PROFIT_THRESHOLD = parseFloat(getOptionalEnvVar('PROFIT_THRESHOLD', '0.5'));
export const LOG_LEVEL = getOptionalEnvVar('LOG_LEVEL', 'info').toLowerCase();
export const MAX_RETRY_ATTEMPTS = parseInt(getOptionalEnvVar('MAX_RETRY_ATTEMPTS', '3'));
export const RETRY_DELAY_MS = parseInt(getOptionalEnvVar('RETRY_DELAY_MS', '1000'));
export const SLIPPAGE_BPS = parseInt(getOptionalEnvVar('SLIPPAGE_BPS', '50')); // 0.5%
export const ENABLE_TRADING = getOptionalEnvVar('ENABLE_TRADING', 'false') === 'true';
export const TRADE_AMOUNT_USDC = parseFloat(getOptionalEnvVar('TRADE_AMOUNT_USDC', '100'));
export const TRADE_COOLDOWN_MS = parseInt(getOptionalEnvVar('TRADE_COOLDOWN_MS', '60000')); // default 60s

// Common token mints (mainnet)
export const USDC_MINT = new PublicKey('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v');

// Token mint registry (runtime updatable)
export const TOKEN_MINTS: Record<string, PublicKey | undefined> = {
    USDC: USDC_MINT,
};

// Validate configuration
if (PROFIT_THRESHOLD <= 0 || PROFIT_THRESHOLD > 100) {
    throw new Error('PROFIT_THRESHOLD must be between 0 and 100');
}

if (!['debug', 'info', 'warn', 'error'].includes(LOG_LEVEL)) {
    throw new Error('LOG_LEVEL must be one of: debug, info, warn, error');
}

// Pool configurations
export interface PoolConfig {
    id: string;
    dex: DexType;
    poolId: PublicKey;
    enabled?: boolean;
}

export const POOLS_TO_MONITOR: PoolConfig[] = [
    { 
        id: 'SOL-USDC-Raydium', 
        dex: 'Raydium', 
        poolId: new PublicKey('58oQChx4yWmvKdwLLZzBi4ChoCc2fqCUWBkwMihLYQo2'),
        enabled: true
    },
    { 
        id: 'SOL-USDC-Orca', 
        dex: 'Orca', 
        // Main SOL/USDC whirlpool with highest liquidity (confirmed by script)
        poolId: new PublicKey('Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE'),
        enabled: true
    }
    // Add more pools here as needed
];

// Runtime configuration helpers (no .env required)
export function registerTokenMint(symbol: string, mint: string | PublicKey): void {
    const key = symbol.toUpperCase();
    TOKEN_MINTS[key] = typeof mint === 'string' ? new PublicKey(mint) : mint;
}

export function upsertPoolConfig(id: string, dex: DexType, poolId: string | PublicKey, enabled: boolean = true): void {
    const targetId = id;
    const pk = typeof poolId === 'string' ? new PublicKey(poolId) : poolId;
    const existingIndex = POOLS_TO_MONITOR.findIndex(p => p.id === targetId);
    const newConfig: PoolConfig = { id: targetId, dex, poolId: pk, enabled };
    if (existingIndex >= 0) {
        POOLS_TO_MONITOR[existingIndex] = newConfig;
    } else {
        POOLS_TO_MONITOR.push(newConfig);
    }
}

export function configureTrump(params: { mint: string | PublicKey; raydiumPool?: string | PublicKey; orcaPool?: string | PublicKey; enable?: boolean }): void {
    const { mint, raydiumPool, orcaPool, enable = true } = params;
    registerTokenMint('TRUMP', mint);
    if (raydiumPool) {
        upsertPoolConfig('TRUMP-USDC-Raydium', 'Raydium', raydiumPool, enable);
    }
    if (orcaPool) {
        upsertPoolConfig('TRUMP-USDC-Orca', 'Orca', orcaPool, enable);
    }
}

// Get only enabled pools
export const getEnabledPools = (): PoolConfig[] => {
    return POOLS_TO_MONITOR.filter(pool => pool.enabled !== false);
};

// Configuration validation
export const validateConfig = (): void => {
    const enabledPools = getEnabledPools();
    if (enabledPools.length === 0) {
        throw new Error('No pools are enabled for monitoring');
    }
    
    console.log(`Configuration loaded successfully:`);
    console.log(`- RPC URL: ${RPC_URL}`);
    console.log(`- Profit threshold: ${PROFIT_THRESHOLD}%`);
    console.log(`- Log level: ${LOG_LEVEL}`);
    console.log(`- Enabled pools: ${enabledPools.length}`);
};