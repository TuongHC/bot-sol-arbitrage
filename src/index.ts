import { ArbitrageBot } from './ArbitrageBot';
import { logger } from './utils/logger';

async function main() {
    let bot: ArbitrageBot | null = null;
    
    try {
        logger.info('Starting Crypto Arbitrage Bot...');
        
        bot = new ArbitrageBot();
        await bot.start();
        
        // Keep the process running
        process.on('SIGINT', () => {
            logger.warn('Received SIGINT, shutting down gracefully...');
            if (bot) {
                bot.stop();
            }
            process.exit(0);
        });
        
        process.on('SIGTERM', () => {
            logger.warn('Received SIGTERM, shutting down gracefully...');
            if (bot) {
                bot.stop();
            }
            process.exit(0);
        });
        
    } catch (error) {
        logger.error('Fatal error during bot execution:', error);
        
        if (bot) {
            bot.stop();
        }
        
        process.exit(1);
    }
}

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
    logger.error('Uncaught Exception:', error);
    process.exit(1);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
    logger.error(`Unhandled Rejection at: ${String(promise)} reason: ${String(reason)}`);
    process.exit(1);
});

main().catch(err => {
    logger.error("Critical error during bot startup:", err);
    process.exit(1);
});