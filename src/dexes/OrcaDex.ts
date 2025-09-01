import { PublicKey, AccountInfo, Keypair } from '@solana/web3.js';
import { AnchorProvider, Wallet } from '@coral-xyz/anchor';
import {
    WhirlpoolContext,
    PriceMath,
    buildWhirlpoolClient,
    WhirlpoolClient,
    TokenInfo,
    ORCA_WHIRLPOOL_PROGRAM_ID,
    ParsableWhirlpool,
} from '@orca-so/whirlpools-sdk';
import { DexType, PoolInfo, PriceUpdate } from '../interfaces';
import { BaseDex } from './BaseDex';
import { BN } from 'bn.js';
import Decimal from 'decimal.js';
import { USDC_MINT } from '../config';

const SOL_MINT = new PublicKey("So11111111111111111111111111111111111111112");

export class OrcaDex extends BaseDex {
    readonly name: DexType = 'Orca';
    private ctx: WhirlpoolContext;
    private client: WhirlpoolClient;
    private lastPrices = new Map<string, number>();

    constructor(connection: any) {
        super(connection);
        const dummyWallet = new Wallet(Keypair.generate());
        const provider = new AnchorProvider(this.connection, dummyWallet, { commitment: "confirmed" });
        this.ctx = WhirlpoolContext.withProvider(provider, ORCA_WHIRLPOOL_PROGRAM_ID);
        this.client = buildWhirlpoolClient(this.ctx);
    }

    async getPoolInfo(poolConfig: { id: string; dex: DexType; poolId: PublicKey }): Promise<PoolInfo | null> {
        try {
            this.logInfo(`Attempting to fetch pool info for ${poolConfig.poolId.toString()}`, poolConfig.id);
            
            // First, validate that the account exists
            const accountInfo = await this.connection.getAccountInfo(poolConfig.poolId);
            if (!accountInfo) {
                this.logError(`Pool account does not exist at address: ${poolConfig.poolId.toString()}`, null, poolConfig.id);
                return null;
            }

            // Check if the account is owned by the Orca Whirlpool program
            if (!accountInfo.owner.equals(ORCA_WHIRLPOOL_PROGRAM_ID)) {
                this.logError(`Pool account is not owned by Orca Whirlpool program. Owner: ${accountInfo.owner.toString()}`, null, poolConfig.id);
                return null;
            }

            this.logInfo(`Account validation passed. Data length: ${accountInfo.data.length} bytes`, poolConfig.id);

            // Get the pool using the SDK
            this.logInfo(`Attempting to fetch pool using Orca SDK...`, poolConfig.id);
            const whirlpool = await this.client.getPool(poolConfig.poolId);
            if (!whirlpool) {
                this.logError(`Whirlpool not found at address: ${poolConfig.poolId.toString()}`, null, poolConfig.id);
                return null;
            }

            this.logInfo(`Successfully fetched whirlpool using SDK`, poolConfig.id);

            const tokenAInfo = whirlpool.getTokenAInfo();
            const tokenBInfo = whirlpool.getTokenBInfo();
            
            // Log pool details for debugging
            this.logInfo(`Pool tokens: A=${tokenAInfo.mint.toString()} (${tokenAInfo.decimals}), B=${tokenBInfo.mint.toString()} (${tokenBInfo.decimals})`, poolConfig.id);
            
            // Determine desired base/quote from id prefix (e.g., TRUMP-USDC-*)
            const [baseSymbol, quoteSymbol] = poolConfig.id.split('-') as [string, string];

            // Infer base orientation relative to Orca token A/B
            // For common USDC-quoted pairs, ensure quote is USDC mint
            let isATokenBase = true;
            if (quoteSymbol?.toUpperCase() === 'USDC') {
                if (tokenAInfo.mint.equals(USDC_MINT)) {
                    isATokenBase = false; // tokenA is quote -> base is tokenB
                } else if (tokenBInfo.mint.equals(USDC_MINT)) {
                    isATokenBase = true; // tokenB is quote -> base is tokenA
                }
            }

            const baseToken: TokenInfo = isATokenBase ? tokenAInfo : tokenBInfo;
            const quoteToken: TokenInfo = isATokenBase ? tokenBInfo : tokenAInfo;

            const poolInfo: PoolInfo = {
                id: poolConfig.id,
                dex: 'Orca',
                poolId: poolConfig.poolId,
                baseMint: baseToken.mint,
                quoteMint: quoteToken.mint,
                baseDecimals: baseToken.decimals,
                quoteDecimals: quoteToken.decimals,
                baseSymbol,
                quoteSymbol,
                metadata: {
                    orcaTokenA: tokenAInfo,
                    orcaTokenB: tokenBInfo,
                    isATokenBase,
                }
            };

            if (!this.validatePoolInfo(poolInfo)) {
                return null;
            }

            this.logInfo(`Pool info loaded successfully - Base: ${baseToken.mint.toString()}, Quote: ${quoteToken.mint.toString()}`, poolConfig.id);
            return poolInfo;
        } catch (error) {
            this.logError(`Failed to get pool info for ${poolConfig.poolId.toString()}`, error, poolConfig.id);
            
            // Additional debugging information
            if (error instanceof Error) {
                this.logError(`Error name: ${error.name}`, null, poolConfig.id);
                this.logError(`Error message: ${error.message}`, null, poolConfig.id);
                if (error.stack) {
                    this.logError(`Error stack: ${error.stack}`, null, poolConfig.id);
                }
            }
            
            return null;
        }
    }

    subscribeToPriceUpdates(poolInfo: PoolInfo, callback: (update: PriceUpdate) => void): () => void {
        try {
            this.logInfo(`Setting up websocket subscription for ${poolInfo.poolId.toString()}`, poolInfo.id);
            const subscriptionId = this.connection.onAccountChange(
                poolInfo.poolId,
                (accountInfo: AccountInfo<Buffer>) => {
                    this.logInfo('Websocket update received', poolInfo.id);
                    this.handlePoolUpdate(poolInfo, accountInfo, callback);
                },
                'confirmed'
            );
            // Aggressive polling with fresh account data to bypass cache
            const pollId = setInterval(async () => {
                try {
                    this.logInfo('Polling for FRESH price update...', poolInfo.id);
                    
                    // Get fresh account data directly from chain (bypass SDK cache)
                    const freshAccountInfo = await this.connection.getAccountInfo(poolInfo.poolId, 'processed');
                    if (!freshAccountInfo) {
                        this.logWarning('No fresh account info available', poolInfo.id);
                        return;
                    }
                    
                    const orcaTokenA = poolInfo.metadata?.orcaTokenA as TokenInfo;
                    const orcaTokenB = poolInfo.metadata?.orcaTokenB as TokenInfo;
                    if (!orcaTokenA || !orcaTokenB) return;
                    
                    // Decode whirlpool account using SDK to obtain exact sqrtPriceX64
                    const parsed: any = ParsableWhirlpool.parse(poolInfo.poolId, freshAccountInfo);
                    if (!parsed) {
                        this.logWarning('Failed to parse whirlpool account', poolInfo.id);
                        return;
                    }
                    const rawSqrt = parsed.sqrtPrice ?? parsed.sqrt_price;
                    if (!rawSqrt) {
                        this.logWarning('Parsed whirlpool missing sqrtPrice', poolInfo.id);
                        return;
                    }
                    const sqrtPriceX64 = new BN(rawSqrt.toString());
                    this.logInfo(`Parsed sqrtPriceX64=${sqrtPriceX64.toString()}`, poolInfo.id);
                    
                    let priceDecimal = PriceMath.sqrtPriceX64ToPrice(sqrtPriceX64, orcaTokenA.decimals, orcaTokenB.decimals);
                    let calculatedPrice = priceDecimal.toNumber();

                    // PriceMath returns tokenB per tokenA. If tokenA is not the base, invert.
                    const isATokenBase = Boolean(poolInfo.metadata?.isATokenBase);
                    if (!isATokenBase && calculatedPrice !== 0) {
                        calculatedPrice = 1 / calculatedPrice;
                    }

                    this.emitIfChanged(poolInfo, calculatedPrice, callback);

                } catch (error) {
                    this.logError('Fresh polling error', error, poolInfo.id);
                }
            }, 5000); // Poll every 5 seconds
            this.logInfo('Subscribed to pool for price updates', poolInfo.id);
            return () => {
                try {
                    this.connection.removeAccountChangeListener(subscriptionId);
                    clearInterval(pollId as any);
                    this.logInfo('Unsubscribed from pool price updates', poolInfo.id);
                } catch (e) {
                    this.logError('Failed to unsubscribe from price updates', e, poolInfo.id);
                }
            };
        } catch (error) {
            this.logError('Failed to subscribe to price updates', error, poolInfo.id);
            return () => {};
        }
    }

    private handlePoolUpdate(
        poolInfo: PoolInfo,
        accountInfo: AccountInfo<Buffer>,
        callback: (update: PriceUpdate) => void
    ): void {
        try {
            const orcaTokenA = poolInfo.metadata?.orcaTokenA as TokenInfo;
            const orcaTokenB = poolInfo.metadata?.orcaTokenB as TokenInfo;

            if (!orcaTokenA || !orcaTokenB) {
                this.logError('Missing metadata in poolInfo', null, poolInfo.id);
                return;
            }

            this.logInfo('Processing websocket update with fresh account data', poolInfo.id);
            // Use SDK parse path for accurate sqrtPrice and consistent pricing
            const parsed: any = ParsableWhirlpool.parse(poolInfo.poolId, accountInfo as any);
            if (!parsed) {
                this.logWarning('Failed to parse whirlpool account from websocket data', poolInfo.id);
                return;
            }
            const rawSqrt = parsed.sqrtPrice ?? parsed.sqrt_price;
            if (!rawSqrt) {
                this.logWarning('Parsed whirlpool missing sqrtPrice in websocket path', poolInfo.id);
                return;
            }
            const sqrtPriceX64 = new BN(rawSqrt.toString());
            let priceDecimal = PriceMath.sqrtPriceX64ToPrice(sqrtPriceX64, orcaTokenA.decimals, orcaTokenB.decimals);
            let calculatedPrice = priceDecimal.toNumber();
            const isATokenBase = Boolean(poolInfo.metadata?.isATokenBase);
            if (!isATokenBase && calculatedPrice !== 0) {
                calculatedPrice = 1 / calculatedPrice;
            }
            this.emitIfChanged(poolInfo, calculatedPrice, callback);
            return;

        } catch (error) {
            this.logError('Error handling websocket pool update', error, poolInfo.id);
        }
    }

    private emitIfChanged(
        poolInfo: PoolInfo,
        calculatedPrice: number,
        callback: (update: PriceUpdate) => void
    ): void {
        if (calculatedPrice > 0 && isFinite(calculatedPrice) && calculatedPrice < 100000) {
            const last = this.lastPrices.get(poolInfo.id);
            const hasLast = typeof last === 'number';
            const relChange = hasLast && last !== 0 ? Math.abs((calculatedPrice - (last as number)) / (last as number)) : 1;
            // Guard against transient spikes/glitches (>50% move vs last tick)
            if (hasLast && relChange > 0.5) {
                this.logWarning(`Discarded spike ${calculatedPrice} (Δ=${(relChange*100).toFixed(2)}%) vs last ${last}`, poolInfo.id);
                return;
            }
            if (!hasLast || relChange > 0.00001) { // Lower threshold to 0.1 bps for more sensitivity
                this.lastPrices.set(poolInfo.id, calculatedPrice);
                this.logInfo(`Price: ${calculatedPrice}`, poolInfo.id);
                const update = this.createPriceUpdate(poolInfo, calculatedPrice);
                callback(update);
            } else if (hasLast) {
                // Log when we skip updates due to small changes
                this.logInfo(`Price unchanged: ${calculatedPrice} (Δ=${(relChange*10000).toFixed(2)} bps)`, poolInfo.id);
            }
            // Only log when price actually changes (moved from always logging)
        } else {
            // Drop absurd values to avoid contaminating downstream logic
            this.logWarning(`Discarded price ${calculatedPrice} (invalid/out-of-range)`, poolInfo.id);
        }
    }

    /**
     * Decode sqrt_price_x64 → real price
     */
    public decodePriceFromWhirlpool(buffer: Buffer, decA: number, decB: number): number {
        try {
            const sqrtPriceLE = buffer.slice(64, 80);
            const sqrtPriceBN = new BN(sqrtPriceLE, 'le');

            const sqrtPrice = new Decimal(sqrtPriceBN.toString());
            const FIXED_SHIFT_BITS = 72;
            const Q = new Decimal(2).pow(FIXED_SHIFT_BITS);
            const sqrtPriceReal = sqrtPrice.div(Q);

            // Price = (sqrtPrice)^2 × 10^(decB - decA)
            const price = sqrtPriceReal.pow(2).mul(new Decimal(10).pow(decB - decA));
            return price.toNumber();
        } catch (error) {
            this.logError('Error decoding price from whirlpool', error);
            return 0;
        }
    }
}
