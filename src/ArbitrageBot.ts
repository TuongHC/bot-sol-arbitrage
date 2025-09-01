import { Connection } from '@solana/web3.js';
import { IDex, PoolInfo, DexError } from './interfaces';
import { PriceManager } from './services/PriceManager';
import { getEnabledPools, validateConfig, RPC_URL, MAX_RETRY_ATTEMPTS, RETRY_DELAY_MS } from './config';
import { logger } from './utils/logger';

// Import DEX implementations
import { RaydiumDex } from './dexes/RaydiumDex';
import { OrcaDex } from './dexes/OrcaDex';

export class ArbitrageBot {
    private connection: Connection;
    private priceManager: PriceManager;
    private dexes: Map<string, IDex> = new Map();
    private errors: DexError[] = [];
    private isRunning: boolean = false;
    private unsubscribers: Array<() => void> = [];

    constructor() {
        this.connection = new Connection(RPC_URL, "confirmed");
        this.priceManager = new PriceManager();
        this.registerDexes();
    }

    private registerDexes(): void {
        try {
            // Register DEX adapters
            this.dexes.set('Raydium', new RaydiumDex(this.connection));
            this.dexes.set('Orca', new OrcaDex(this.connection));
            // this.dexes.set('Meteora', new MeteoraDex(this.connection));
            
            logger.info(`Registered ${this.dexes.size} DEX adapters`, 'ArbitrageBot');
        } catch (error) {
            logger.error('Failed to register DEX adapters:', error, 'ArbitrageBot');
            throw error;
        }
    }

    public async start(): Promise<void> {
        if (this.isRunning) {
            logger.warn('Bot is already running', 'ArbitrageBot');
            return;
        }

        try {
            logger.info('Starting Arbitrage Bot...', 'ArbitrageBot');
            
            // Validate configuration
            validateConfig();
            
            this.isRunning = true;
            
            logger.info('[1/3] Loading pool configurations...', 'ArbitrageBot');
            const enabledPools = getEnabledPools();
            logger.info(`Found ${enabledPools.length} enabled pools to monitor`, 'ArbitrageBot');

            logger.info('[2/3] Initializing pool connections...', 'ArbitrageBot');
            await this.initializePools(enabledPools);

            logger.info('[3/3] Starting price monitoring...', 'ArbitrageBot');
            this.startMonitoring();
            
            logger.info('Bot initialization completed successfully!', 'ArbitrageBot');
            logger.info('Waiting for market signals...', 'ArbitrageBot');
            
        } catch (error) {
            this.isRunning = false;
            logger.error('Failed to start bot:', error, 'ArbitrageBot');
            throw error;
        }
    }

    private async initializePools(poolConfigs: any[]): Promise<void> {
        const initializationPromises = poolConfigs.map(async (poolConfig) => {
            return this.initializePoolWithRetry(poolConfig);
        });

        const results = await Promise.allSettled(initializationPromises);
        
        let successCount = 0;
        let failureCount = 0;

        results.forEach((result, index) => {
            const poolConfig = poolConfigs[index];
            if (result.status === 'fulfilled' && result.value) {
                successCount++;
                logger.info(`Successfully initialized: ${poolConfig.id}`, 'ArbitrageBot');
            } else {
                failureCount++;
                logger.error(`Failed to initialize: ${poolConfig.id}`, undefined, 'ArbitrageBot');
                if (result.status === 'rejected') {
                    logger.error(`Error: ${String(result.reason)}`, undefined, 'ArbitrageBot');
                }
            }
        });

        logger.info(`Pool initialization summary: ${successCount} successful, ${failureCount} failed`, 'ArbitrageBot');
        
        if (successCount === 0) {
            throw new Error('No pools were successfully initialized');
        }
    }

    private async initializePoolWithRetry(poolConfig: any, attempt: number = 1): Promise<boolean> {
        try {
            const dexAdapter = this.dexes.get(poolConfig.dex);
            if (!dexAdapter) {
                logger.warn(`No adapter found for DEX: ${poolConfig.dex}. Skipping pool ${poolConfig.id}`, 'ArbitrageBot');
                return false;
            }

            const poolInfo = await dexAdapter.getPoolInfo(poolConfig);
            if (!poolInfo) {
                throw new Error('Failed to get pool info');
            }

            // Subscribe to price updates
            const unsubscribe = dexAdapter.subscribeToPriceUpdates(poolInfo, (update) => {
                this.priceManager.handleNewPriceUpdate(update);
            });
            this.unsubscribers.push(unsubscribe);

            return true;

        } catch (error) {
            if (attempt < MAX_RETRY_ATTEMPTS) {
                logger.warn(`Attempt ${attempt} failed for ${poolConfig.id}, retrying in ${RETRY_DELAY_MS}ms...`, 'ArbitrageBot');
                await this.delay(RETRY_DELAY_MS);
                return this.initializePoolWithRetry(poolConfig, attempt + 1);
            } else {
                const dexError: DexError = {
                    dex: poolConfig.dex,
                    poolId: poolConfig.id,
                    error: error as Error,
                    timestamp: Date.now()
                };
                this.errors.push(dexError);
                
                logger.error(`Failed to initialize ${poolConfig.id} after ${MAX_RETRY_ATTEMPTS} attempts:`, error, 'ArbitrageBot');
                return false;
            }
        }
    }

    private startMonitoring(): void {
        // Set up periodic status reporting
        setInterval(() => {
            this.reportStatus();
        }, 60000); // Report every 60 seconds to reduce noise

        // Set up periodic cleanup
        setInterval(() => {
            this.priceManager.clearOldData();
        }, 60000); // Clean up every minute
    }

    private reportStatus(): void {
        const status = this.priceManager.getStatus();
        logger.info(`Bot Status Report: activePools=${status.totalPools}, totalUpdates=${status.totalUpdates}, opportunities=${status.arbitrageOpportunities}, avgProfit=${status.averageProfitPercentage.toFixed(4)}%, errors=${this.errors.length}`, 'ArbitrageBot');
    }

    public stop(): void {
        this.isRunning = false;
        logger.info('Stopping Arbitrage Bot...', 'ArbitrageBot');
        // Unsubscribe from all subscriptions
        for (const unsubscribe of this.unsubscribers) {
            try {
                unsubscribe();
            } catch (e) {
                logger.error('Error during unsubscribe', e, 'ArbitrageBot');
            }
        }
        this.unsubscribers = [];
    }

    public getStatus(): {
        isRunning: boolean;
        totalPools: number;
        totalUpdates: number;
        arbitrageOpportunities: number;
        errors: number;
    } {
        const priceManagerStatus = this.priceManager.getStatus();
        return {
            isRunning: this.isRunning,
            totalPools: priceManagerStatus.totalPools,
            totalUpdates: priceManagerStatus.totalUpdates,
            arbitrageOpportunities: priceManagerStatus.arbitrageOpportunities,
            errors: this.errors.length
        };
    }

    public getErrors(): DexError[] {
        return [...this.errors];
    }

    public getPriceManager(): PriceManager {
        return this.priceManager;
    }

    private delay(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}