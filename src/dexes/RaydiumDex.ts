import { PublicKey, AccountInfo } from '@solana/web3.js';
import { LIQUIDITY_STATE_LAYOUT_V4, SPL_ACCOUNT_LAYOUT } from '@raydium-io/raydium-sdk';
import { DexType, PoolInfo, PriceUpdate } from '../interfaces';
import { BaseDex } from './BaseDex';
import Decimal from 'decimal.js';
import BN from 'bn.js';

export class RaydiumDex extends BaseDex {
    readonly name: DexType = 'Raydium';
    private poolStates = new Map<string, { baseReserve: BN; quoteReserve: BN }>();
    private lastPrices = new Map<string, number>();

    async getPoolInfo(poolConfig: { id: string; dex: DexType; poolId: PublicKey }): Promise<PoolInfo | null> {
        try {
            const accountInfo = await this.connection.getAccountInfo(poolConfig.poolId);
            if (!accountInfo) {
                this.logError('Pool account not found', null, poolConfig.id);
                return null;
            }

            const decoded = LIQUIDITY_STATE_LAYOUT_V4.decode(accountInfo.data);
            const [baseSymbol, quoteSymbol] = poolConfig.id.split('-') as [string, string];

            // Get initial balances
            const vaultInfos = await this.connection.getMultipleAccountsInfo([decoded.baseVault, decoded.quoteVault]);
            if (!vaultInfos[0] || !vaultInfos[1]) {
                this.logError('Vault accounts not found', null, poolConfig.id);
                return null;
            }
            
            const baseReserve = SPL_ACCOUNT_LAYOUT.decode(vaultInfos[0].data).amount;
            const quoteReserve = SPL_ACCOUNT_LAYOUT.decode(vaultInfos[1].data).amount;
            this.poolStates.set(poolConfig.poolId.toString(), { baseReserve, quoteReserve });

            const poolInfo: PoolInfo = {
                ...poolConfig,
                baseMint: decoded.baseMint,
                quoteMint: decoded.quoteMint,
                baseDecimals: decoded.baseDecimal.toNumber(),
                quoteDecimals: decoded.quoteDecimal.toNumber(),
                baseSymbol,
                quoteSymbol,
                metadata: {
                    baseVault: decoded.baseVault,
                    quoteVault: decoded.quoteVault,
                },
            };

            if (!this.validatePoolInfo(poolInfo)) {
                return null;
            }

            this.logInfo(`Pool info loaded successfully`, poolConfig.id);
            return poolInfo;
        } catch (error) {
            this.logError('Failed to get pool info', error, poolConfig.id);
            return null;
        }
    }

    subscribeToPriceUpdates(poolInfo: PoolInfo, callback: (update: PriceUpdate) => void): () => void {
        try {
            const baseVault = poolInfo.metadata?.baseVault as PublicKey;
            const quoteVault = poolInfo.metadata?.quoteVault as PublicKey;

            if (!baseVault || !quoteVault) {
                this.logError('Missing vault addresses in metadata', null, poolInfo.id);
                return () => {};
            }

            this.logInfo(`Setting up vault subscriptions: base=${baseVault.toString()}, quote=${quoteVault.toString()}`, poolInfo.id);
            
            const baseSubId = this.connection.onAccountChange(baseVault, (info) => {
                this.logInfo('Base vault update received', poolInfo.id);
                this.handleVaultChange(poolInfo, 'base', info, callback);
            }, 'processed');
            const quoteSubId = this.connection.onAccountChange(quoteVault, (info) => {
                this.logInfo('Quote vault update received', poolInfo.id);
                this.handleVaultChange(poolInfo, 'quote', info, callback);
            }, 'processed');
            
            this.logInfo(`Subscribed to vaults for price updates`, poolInfo.id);
            return () => {
                try {
                    this.connection.removeAccountChangeListener(baseSubId);
                    this.connection.removeAccountChangeListener(quoteSubId);
                    this.logInfo('Unsubscribed from vault price updates', poolInfo.id);
                } catch (e) {
                    this.logError('Failed to unsubscribe from vault updates', e, poolInfo.id);
                }
            };
        } catch (error) {
            this.logError('Failed to subscribe to price updates', error, poolInfo.id);
            return () => {};
        }
    }

    private handleVaultChange(
        poolInfo: PoolInfo, 
        vaultType: 'base' | 'quote', 
        accountInfo: AccountInfo<Buffer>, 
        callback: (update: PriceUpdate) => void
    ): void {
        try {
            const poolState = this.poolStates.get(poolInfo.poolId.toString());
            if (!poolState) {
                this.logWarning('Pool state not found, skipping update', poolInfo.id);
                return;
            }

            const newBalance = SPL_ACCOUNT_LAYOUT.decode(accountInfo.data).amount;
            
            if (vaultType === 'base') {
                poolState.baseReserve = newBalance;
            } else {
                poolState.quoteReserve = newBalance;
            }

            const price = this.calculatePrice(poolInfo, poolState.baseReserve, poolState.quoteReserve);
            if (price > 0) {
                const last = this.lastPrices.get(poolInfo.id);
                const hasLast = typeof last === 'number';
                const relChange = hasLast && last !== 0 ? Math.abs((price - (last as number)) / (last as number)) : 1;
                // Lower threshold to 0.1 bps for more sensitivity
                if (!hasLast || relChange > 0.00001) {
                    this.lastPrices.set(poolInfo.id, price);
                    this.logInfo(`Price: ${price.toFixed(6)}`, poolInfo.id);
                    const update = this.createPriceUpdate(poolInfo, price);
                    callback(update);
                } else if (hasLast) {
                    // Log when we skip updates due to small changes
                    this.logInfo(`Price unchanged: ${price.toFixed(6)} (Δ=${(relChange*10000).toFixed(2)} bps)`, poolInfo.id);
                }
            }
        } catch (error) {
            this.logError('Error handling vault change', error, poolInfo.id);
        }
    }

    private calculatePrice(poolInfo: PoolInfo, baseReserve: BN, quoteReserve: BN): number {
        try {
            if (baseReserve.isZero() || quoteReserve.isZero()) return 0;
            
            const baseAmount = new Decimal(baseReserve.toString()).div(new Decimal(10).pow(poolInfo.baseDecimals));
            const quoteAmount = new Decimal(quoteReserve.toString()).div(new Decimal(10).pow(poolInfo.quoteDecimals));
            
            const price = quoteAmount.div(baseAmount).toNumber();
            return price;
        } catch (error) {
            this.logError('Error calculating price', error, poolInfo.id);
            return 0;
        }
    }
}