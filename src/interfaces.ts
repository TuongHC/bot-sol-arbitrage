import { Connection, PublicKey } from '@solana/web3.js';

export type DexType = 'Raydium' | 'Orca' | 'Meteora' | 'Jupiter';

// Static pool configuration information
export interface PoolInfo {
    id: string; // Unique ID, e.g., 'SOL-USDC-Raydium'
    dex: DexType;
    poolId: PublicKey;
    baseMint: PublicKey;
    quoteMint: PublicKey;
    baseDecimals: number;
    quoteDecimals: number;
    baseSymbol: string;
    quoteSymbol: string;
    // DEX-specific properties can be stored here
    metadata?: Record<string, any>;
}

// Price update event interface
export interface PriceUpdate {
    poolInfo: PoolInfo;
    price: number;
    timestamp: number;
}

// Arbitrage opportunity interface
export interface ArbitrageOpportunity {
    pair: string;
    buyPool: PriceUpdate;
    sellPool: PriceUpdate;
    profitPercentage: number;
    timestamp: number;
}

// Interface for all DEX adapter classes
export interface IDex {
    readonly name: DexType;
    connection: Connection;
    getPoolInfo(poolConfig: { id: string; dex: DexType; poolId: PublicKey }): Promise<PoolInfo | null>;
    subscribeToPriceUpdates(poolInfo: PoolInfo, callback: (update: PriceUpdate) => void): () => void;
}

// Error handling interface
export interface DexError {
    dex: DexType;
    poolId: string;
    error: Error;
    timestamp: number;
}

// Logging interface
export interface LogEntry {
    level: 'debug' | 'info' | 'warn' | 'error';
    message: string;
    timestamp: number;
    dex?: DexType;
    poolId?: string;
    data?: any;
}

// Statistics interface
export interface PoolStatistics {
    poolId: string;
    dex: DexType;
    totalUpdates: number;
    lastUpdate: number;
    averagePrice: number;
    minPrice: number;
    maxPrice: number;
    priceVolatility: number;
}

// Configuration interface
export interface BotConfig {
    rpcUrl: string;
    profitThreshold: number;
    logLevel: string;
    maxRetryAttempts: number;
    retryDelayMs: number;
}