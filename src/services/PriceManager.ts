import { PriceUpdate, PoolInfo, ArbitrageOpportunity, PoolStatistics } from '../interfaces';
import { ENABLE_TRADING, PROFIT_THRESHOLD, SLIPPAGE_BPS, TRADE_AMOUNT_USDC, TRADE_COOLDOWN_MS } from '../config';
import { logger } from '../utils/logger';
import { TradeExecutor } from './TradeExecutor';

export class PriceManager {
    // Latest prices by pool ID
    private latestPrices = new Map<string, PriceUpdate>();
    
    // Statistics tracking
    private poolStats = new Map<string, PoolStatistics>();
    
    // Arbitrage opportunities found
    private arbitrageOpportunities: ArbitrageOpportunity[] = [];
    private tradeExecutor = new TradeExecutor();
    // Cooldown tracker: ensure only one trade per pair per minute
    private lastTradeByPair = new Map<string, number>();

    // Cache last emitted opportunity per pair to avoid duplicates
    private lastEmittedByPair = new Map<string, { buyId: string; sellId: string; priceBuy: number; priceSell: number; ts: number }>();

    public handleNewPriceUpdate(update: PriceUpdate): void {
        try {
            // Sanity checks to avoid contaminating state with bad ticks
            if (!isFinite(update.price) || update.price <= 0 || update.price > 100000) {
                // Suppress noisy warn; keep as debug
                logger.debug(`Discarding out-of-range price ${update.price} from ${update.poolInfo.id}`, 'PriceManager');
                return;
            }
            const previous = this.latestPrices.get(update.poolInfo.id);
            this.latestPrices.set(update.poolInfo.id, update);
            this.updatePoolStatistics(update);
            
            // Check for arbitrage opportunities
            this.checkForArbitrage(update.poolInfo);

            // Log latest price per update (centralized)
            const pair = `${update.poolInfo.baseSymbol}-${update.poolInfo.quoteSymbol}`;
            const prevPrice = previous?.price;
            if (typeof prevPrice === 'number') {
                const diff = update.price - prevPrice;
                const pct = prevPrice !== 0 ? (diff / prevPrice) * 100 : 0;
                logger.info(`Latest ${pair} on ${update.poolInfo.id}: ${update.price.toFixed(6)} (${diff >= 0 ? '+' : ''}${diff.toFixed(6)}, ${pct.toFixed(4)}%)`, 'PriceManager');
            } else {
                logger.info(`Latest ${pair} on ${update.poolInfo.id}: ${update.price.toFixed(6)}`, 'PriceManager');
            }
        } catch (error) {
            logger.error(`Error handling price update for ${update.poolInfo.id}:`, error, 'PriceManager');
        }
    }

    private updatePoolStatistics(update: PriceUpdate): void {
        const poolId = update.poolInfo.id;
        const existingStats = this.poolStats.get(poolId) || {
            poolId,
            dex: update.poolInfo.dex,
            totalUpdates: 0,
            lastUpdate: 0,
            averagePrice: 0,
            minPrice: Infinity,
            maxPrice: 0,
            priceVolatility: 0
        };

        // Update basic stats
        existingStats.totalUpdates++;
        existingStats.lastUpdate = update.timestamp;
        
        // Update price range
        if (update.price < existingStats.minPrice) {
            existingStats.minPrice = update.price;
        }
        if (update.price > existingStats.maxPrice) {
            existingStats.maxPrice = update.price;
        }

        // Update average price (simple moving average)
        const totalValue = existingStats.averagePrice * (existingStats.totalUpdates - 1) + update.price;
        existingStats.averagePrice = totalValue / existingStats.totalUpdates;

        // Calculate volatility (simplified)
        if (existingStats.totalUpdates > 1) {
            const priceRange = existingStats.maxPrice - existingStats.minPrice;
            existingStats.priceVolatility = priceRange / existingStats.averagePrice;
        }

        this.poolStats.set(poolId, existingStats);
    }

    private checkForArbitrage(updatedPool: PoolInfo): void {
        try {
            const pairIdentifier = `${updatedPool.baseSymbol}-${updatedPool.quoteSymbol}`;
            const relevantPrices: PriceUpdate[] = [];

            // Collect all prices for the same trading pair
            for (const priceUpdate of this.latestPrices.values()) {
                const currentPairIdentifier = `${priceUpdate.poolInfo.baseSymbol}-${priceUpdate.poolInfo.quoteSymbol}`;
                if (currentPairIdentifier === pairIdentifier) {
                    relevantPrices.push(priceUpdate);
                }
            }

            if (relevantPrices.length < 2) {
                return; // Need at least 2 pools to compare
            }

            // Find min and max prices
            let minPriceUpdate = relevantPrices[0];
            let maxPriceUpdate = relevantPrices[0];

            for (let i = 1; i < relevantPrices.length; i++) {
                if (relevantPrices[i].price < minPriceUpdate.price) {
                    minPriceUpdate = relevantPrices[i];
                }
                if (relevantPrices[i].price > maxPriceUpdate.price) {
                    maxPriceUpdate = relevantPrices[i];
                }
            }

            // Validate prices and calculate profit
            if (minPriceUpdate.price > 0 && maxPriceUpdate.price > minPriceUpdate.price) {
                const profitPercentage = ((maxPriceUpdate.price - minPriceUpdate.price) / minPriceUpdate.price) * 100;

                // Filter out unrealistic opportunities (more than 100% profit is usually a calculation error)
                if (profitPercentage > PROFIT_THRESHOLD && profitPercentage < 100) {
                    // Deduplicate identical opportunities within a short window
                    const last = this.lastEmittedByPair.get(pairIdentifier);
                    const sameAsLast = last &&
                        last.buyId === minPriceUpdate.poolInfo.id &&
                        last.sellId === maxPriceUpdate.poolInfo.id &&
                        Math.abs(last.priceBuy - minPriceUpdate.price) < 1e-9 &&
                        Math.abs(last.priceSell - maxPriceUpdate.price) < 1e-9;
                    if (sameAsLast && Date.now() - (last?.ts || 0) < 5000) {
                        return; // skip duplicate within 5s
                    }

                    const opportunity: ArbitrageOpportunity = {
                        pair: pairIdentifier,
                        buyPool: minPriceUpdate,
                        sellPool: maxPriceUpdate,
                        profitPercentage,
                        timestamp: Date.now()
                    };

                    this.arbitrageOpportunities.push(opportunity);
                    this.logArbitrageOpportunity(opportunity);

                    // Execute trade if enabled and profitable after slippage
                    if (ENABLE_TRADING) {
                        const now = Date.now();
                        const lastTs = this.lastTradeByPair.get(pairIdentifier) || 0;
                        if (now - lastTs < TRADE_COOLDOWN_MS) {
                            logger.debug(`Skip trade due to 60s cooldown for ${pairIdentifier}`, 'PriceManager');
                            return;
                        }
                        const expectedBuy = minPriceUpdate.price * (1 + SLIPPAGE_BPS / 10000);
                        const expectedSell = maxPriceUpdate.price * (1 - SLIPPAGE_BPS / 10000);
                        const netPnl = (expectedSell - expectedBuy) / expectedBuy * 100;
                        if (netPnl > 0.0) {
                            logger.info(`EXECUTE TRADE (${netPnl.toFixed(4)}% after slippage) amount=${TRADE_AMOUNT_USDC} USDC`, 'PriceManager');
                            this.tradeExecutor.execute(
                                opportunity,
                                SLIPPAGE_BPS,
                                TRADE_AMOUNT_USDC
                            ).then(() => {
                                this.lastTradeByPair.set(pairIdentifier, Date.now());
                            }).catch(err => logger.error('Trade execution failed', err, 'PriceManager'));
                        } else {
                            logger.debug(`Skip trade, negative after slippage (net=${netPnl.toFixed(4)}%)`, 'PriceManager');
                        }
                    }

                    this.lastEmittedByPair.set(pairIdentifier, {
                        buyId: minPriceUpdate.poolInfo.id,
                        sellId: maxPriceUpdate.poolInfo.id,
                        priceBuy: minPriceUpdate.price,
                        priceSell: maxPriceUpdate.price,
                        ts: Date.now(),
                    });
                } else if (profitPercentage >= 100) {
                    // Suppress noisy warn; keep as debug for diagnostics
                    logger.debug(`Suspicious price difference detected: ${profitPercentage.toFixed(2)}%`, 'PriceManager');
                    logger.debug(`Min price: ${minPriceUpdate.price.toFixed(6)} (${minPriceUpdate.poolInfo.id})`, 'PriceManager');
                    logger.debug(`Max price: ${maxPriceUpdate.price.toFixed(6)} (${maxPriceUpdate.poolInfo.id})`, 'PriceManager');
                }
            }
        } catch (error) {
            logger.error(`Error checking for arbitrage:`, error, 'PriceManager');
        }
    }

    private logArbitrageOpportunity(opportunity: ArbitrageOpportunity): void {
        logger.info(`ARBITRAGE OPPORTUNITY (${opportunity.profitPercentage.toFixed(4)}%) pair=${opportunity.pair} buy=${opportunity.buyPool.poolInfo.id}:${opportunity.buyPool.price.toFixed(6)} sell=${opportunity.sellPool.poolInfo.id}:${opportunity.sellPool.price.toFixed(6)} ts=${new Date(opportunity.timestamp).toISOString()}`, 'PriceManager');
        
        // TODO: Trigger trading logic here
        // this.executeArbitrageTrade(opportunity);
    }

    public getPoolStatistics(poolId: string): PoolStatistics | undefined {
        return this.poolStats.get(poolId);
    }

    public getAllPoolStatistics(): PoolStatistics[] {
        return Array.from(this.poolStats.values());
    }

    public getLatestPrices(): Map<string, PriceUpdate> {
        return new Map(this.latestPrices);
    }

    public getArbitrageOpportunities(): ArbitrageOpportunity[] {
        return [...this.arbitrageOpportunities];
    }

    public getArbitrageOpportunitiesByPair(pair: string): ArbitrageOpportunity[] {
        return this.arbitrageOpportunities.filter(opp => opp.pair === pair);
    }

    public clearOldData(maxAgeMs: number = 24 * 60 * 60 * 1000): void {
        const cutoffTime = Date.now() - maxAgeMs;
        
        // Clear old price updates
        for (const [poolId, update] of this.latestPrices.entries()) {
            if (update.timestamp < cutoffTime) {
                this.latestPrices.delete(poolId);
            }
        }

        // Clear old arbitrage opportunities
        this.arbitrageOpportunities = this.arbitrageOpportunities.filter(
            opp => opp.timestamp > cutoffTime
        );
    }

    public getStatus(): {
        totalPools: number;
        totalUpdates: number;
        arbitrageOpportunities: number;
        averageProfitPercentage: number;
    } {
        const totalPools = this.latestPrices.size;
        const totalUpdates = Array.from(this.poolStats.values()).reduce(
            (sum, stats) => sum + stats.totalUpdates, 0
        );
        const arbitrageOpportunities = this.arbitrageOpportunities.length;
        const averageProfitPercentage = this.arbitrageOpportunities.length > 0
            ? this.arbitrageOpportunities.reduce((sum, opp) => sum + opp.profitPercentage, 0) / this.arbitrageOpportunities.length
            : 0;

        return {
            totalPools,
            totalUpdates,
            arbitrageOpportunities,
            averageProfitPercentage
        };
    }
}