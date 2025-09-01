import { ArbitrageBot } from '../ArbitrageBot';
import { PriceManager } from '../services/PriceManager';
import { ValidationUtil } from '../utils/validation';

// Mock the Solana connection
jest.mock('@solana/web3.js', () => ({
    Connection: jest.fn().mockImplementation(() => ({
        getAccountInfo: jest.fn(),
        onAccountChange: jest.fn(),
        getMultipleAccountsInfo: jest.fn()
    })),
    PublicKey: jest.fn().mockImplementation((key) => ({ toString: () => key }))
}));

describe('ArbitrageBot', () => {
    let bot: ArbitrageBot;

    beforeEach(() => {
        // Reset environment variables for testing
        process.env.HELIUS_RPC_URL = 'https://test-rpc.com';
        process.env.PROFIT_THRESHOLD = '0.1';
        process.env.LOG_LEVEL = 'error'; // Suppress logs during tests
        
        bot = new ArbitrageBot();
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    describe('Initialization', () => {
        it('should create bot instance successfully', () => {
            expect(bot).toBeInstanceOf(ArbitrageBot);
        });

        it('should have price manager initialized', () => {
            expect(bot.getPriceManager()).toBeInstanceOf(PriceManager);
        });

        it('should start with stopped state', () => {
            const status = bot.getStatus();
            expect(status.isRunning).toBe(false);
        });
    });

    describe('Status Management', () => {
        it('should return correct initial status', () => {
            const status = bot.getStatus();
            expect(status).toEqual({
                isRunning: false,
                totalPools: 0,
                totalUpdates: 0,
                arbitrageOpportunities: 0,
                errors: 0
            });
        });

        it('should return empty errors list initially', () => {
            const errors = bot.getErrors();
            expect(errors).toEqual([]);
        });
    });

    describe('Configuration Validation', () => {
        it('should validate positive numbers', () => {
            expect(ValidationUtil.isPositiveNumber(5)).toBe(true);
            expect(ValidationUtil.isPositiveNumber(0)).toBe(false);
            expect(ValidationUtil.isPositiveNumber(-1)).toBe(false);
            expect(ValidationUtil.isPositiveNumber('5')).toBe(false);
        });

        it('should validate percentages', () => {
            expect(ValidationUtil.isValidPercentage(50)).toBe(true);
            expect(ValidationUtil.isValidPercentage(0)).toBe(true);
            expect(ValidationUtil.isValidPercentage(100)).toBe(true);
            expect(ValidationUtil.isValidPercentage(101)).toBe(false);
            expect(ValidationUtil.isValidPercentage(-1)).toBe(false);
        });

        it('should validate non-empty strings', () => {
            expect(ValidationUtil.isNonEmptyString('test')).toBe(true);
            expect(ValidationUtil.isNonEmptyString('')).toBe(false);
            expect(ValidationUtil.isNonEmptyString('   ')).toBe(false);
            expect(ValidationUtil.isNonEmptyString(123)).toBe(false);
        });
    });

    describe('Error Handling', () => {
        it('should handle missing RPC URL gracefully', () => {
            delete process.env.HELIUS_RPC_URL;
            
            expect(() => {
                new ArbitrageBot();
            }).toThrow('Missing required environment variable: HELIUS_RPC_URL');
        });

        it('should handle invalid profit threshold', () => {
            process.env.PROFIT_THRESHOLD = '150'; // Invalid percentage
            
            expect(() => {
                new ArbitrageBot();
            }).toThrow('PROFIT_THRESHOLD must be between 0 and 100');
        });
    });

    describe('Price Manager Integration', () => {
        it('should provide access to price manager', () => {
            const priceManager = bot.getPriceManager();
            expect(priceManager).toBeInstanceOf(PriceManager);
        });

        it('should return correct price manager status', () => {
            const priceManager = bot.getPriceManager();
            const status = priceManager.getStatus();
            
            expect(status).toEqual({
                totalPools: 0,
                totalUpdates: 0,
                arbitrageOpportunities: 0,
                averageProfitPercentage: 0
            });
        });
    });
});

describe('PriceManager', () => {
    let priceManager: PriceManager;

    beforeEach(() => {
        priceManager = new PriceManager();
    });

    describe('Statistics Tracking', () => {
        it('should track pool statistics correctly', () => {
            const mockUpdate = {
                poolInfo: {
                    id: 'test-pool',
                    dex: 'Raydium' as const,
                    poolId: { toString: () => 'test-pool-id' },
                    baseMint: { toString: () => 'base-mint' },
                    quoteMint: { toString: () => 'quote-mint' },
                    baseDecimals: 9,
                    quoteDecimals: 6,
                    baseSymbol: 'SOL',
                    quoteSymbol: 'USDC'
                },
                price: 100.5,
                timestamp: Date.now()
            };

            priceManager.handleNewPriceUpdate(mockUpdate);
            
            const stats = priceManager.getPoolStatistics('test-pool');
            expect(stats).toBeDefined();
            expect(stats?.totalUpdates).toBe(1);
            expect(stats?.averagePrice).toBe(100.5);
        });

        it('should calculate average price correctly', () => {
            const mockUpdate1 = {
                poolInfo: {
                    id: 'test-pool',
                    dex: 'Raydium' as const,
                    poolId: { toString: () => 'test-pool-id' },
                    baseMint: { toString: () => 'base-mint' },
                    quoteMint: { toString: () => 'quote-mint' },
                    baseDecimals: 9,
                    quoteDecimals: 6,
                    baseSymbol: 'SOL',
                    quoteSymbol: 'USDC'
                },
                price: 100,
                timestamp: Date.now()
            };

            const mockUpdate2 = {
                ...mockUpdate1,
                price: 200
            };

            priceManager.handleNewPriceUpdate(mockUpdate1);
            priceManager.handleNewPriceUpdate(mockUpdate2);
            
            const stats = priceManager.getPoolStatistics('test-pool');
            expect(stats?.averagePrice).toBe(150);
            expect(stats?.totalUpdates).toBe(2);
        });
    });

    describe('Data Cleanup', () => {
        it('should clean old data correctly', () => {
            const oldTimestamp = Date.now() - (25 * 60 * 60 * 1000); // 25 hours ago
            const newTimestamp = Date.now();

            // Add old and new data
            priceManager.handleNewPriceUpdate({
                poolInfo: {
                    id: 'old-pool',
                    dex: 'Raydium' as const,
                    poolId: { toString: () => 'old-pool-id' },
                    baseMint: { toString: () => 'base-mint' },
                    quoteMint: { toString: () => 'quote-mint' },
                    baseDecimals: 9,
                    quoteDecimals: 6,
                    baseSymbol: 'SOL',
                    quoteSymbol: 'USDC'
                },
                price: 100,
                timestamp: oldTimestamp
            });

            priceManager.handleNewPriceUpdate({
                poolInfo: {
                    id: 'new-pool',
                    dex: 'Raydium' as const,
                    poolId: { toString: () => 'new-pool-id' },
                    baseMint: { toString: () => 'base-mint' },
                    quoteMint: { toString: () => 'quote-mint' },
                    baseDecimals: 9,
                    quoteDecimals: 6,
                    baseSymbol: 'SOL',
                    quoteSymbol: 'USDC'
                },
                price: 100,
                timestamp: newTimestamp
            });

            // Clean data older than 24 hours
            priceManager.clearOldData(24 * 60 * 60 * 1000);

            const status = priceManager.getStatus();
            expect(status.totalPools).toBe(1); // Only new pool should remain
        });
    });
});
