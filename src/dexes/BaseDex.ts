import { Connection, PublicKey } from '@solana/web3.js';
import { IDex, DexType, PoolInfo, PriceUpdate } from '../interfaces';
import { logger } from '../utils/logger';

export abstract class BaseDex implements IDex {
    abstract readonly name: DexType;
    
    constructor(public connection: Connection) {}

    abstract getPoolInfo(poolConfig: { id: string; dex: DexType; poolId: PublicKey }): Promise<PoolInfo | null>;
    abstract subscribeToPriceUpdates(poolInfo: PoolInfo, callback: (update: PriceUpdate) => void): () => void;

    protected logInfo(message: string, poolId?: string): void {
        const poolInfo = poolId ? `[${this.name}:${poolId}]` : `[${this.name}]`;
        logger.info(`${poolInfo} ${message}`, this.name);
    }

    protected logError(message: string, error?: any, poolId?: string): void {
        const poolInfo = poolId ? `[${this.name}:${poolId}]` : `[${this.name}]`;
        logger.error(`${poolInfo} ${message}`, error, this.name);
    }

    protected logWarning(message: string, poolId?: string): void {
        const poolInfo = poolId ? `[${this.name}:${poolId}]` : `[${this.name}]`;
        logger.warn(`${poolInfo} ${message}`, this.name);
    }

    protected validatePoolInfo(poolInfo: PoolInfo): boolean {
        if (!poolInfo.baseMint || !poolInfo.quoteMint) {
            this.logError('Invalid pool info: missing mint addresses', null, poolInfo.id);
            return false;
        }
        if (poolInfo.baseDecimals < 0 || poolInfo.quoteDecimals < 0) {
            this.logError('Invalid pool info: invalid decimals', null, poolInfo.id);
            return false;
        }
        return true;
    }

    protected createPriceUpdate(poolInfo: PoolInfo, price: number): PriceUpdate {
        return {
            poolInfo,
            price,
            timestamp: Date.now(),
        };
    }
}
