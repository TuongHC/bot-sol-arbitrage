# Crypto Arbitrage Bot

A sophisticated Solana-based arbitrage bot that monitors multiple DEXes for price differences and identifies profitable trading opportunities.

## Features

- **Multi-DEX Support**: Currently supports Raydium and Orca DEXes
- **Real-time Price Monitoring**: WebSocket-based price updates for instant arbitrage detection
- **Configurable Profit Thresholds**: Set minimum profit percentages for trade execution
- **Comprehensive Error Handling**: Robust error handling with retry mechanisms
- **Statistics Tracking**: Detailed statistics on pool performance and arbitrage opportunities
- **Graceful Shutdown**: Proper cleanup and shutdown handling
- **Extensible Architecture**: Easy to add new DEXes and trading pairs

## Architecture

```
src/
├── dexes/           # DEX-specific implementations
│   ├── BaseDex.ts   # Abstract base class for DEX adapters
│   ├── RaydiumDex.ts
│   ├── OrcaDex.ts
│   └── MeteoraDex.ts
├── services/        # Core business logic
│   └── PriceManager.ts
├── utils/           # Utility functions
│   ├── logger.ts
│   ├── retry.ts
│   ├── validation.ts
│   └── orca-helper.ts
├── scripts/         # Utility scripts
│   └── validate-orca-pools.ts
├── interfaces.ts    # TypeScript interfaces
├── config.ts        # Configuration management
├── ArbitrageBot.ts  # Main bot class
└── index.ts         # Application entry point
```

## Prerequisites

- Node.js 18+ 
- pnpm (recommended) or npm
- Solana RPC endpoint (Helius recommended)

## Installation

1. **Clone the repository**:
   ```bash
   git clone <repository-url>
   cd crypto-arbitrage
   ```

2. **Install dependencies**:
   ```bash
   pnpm install
   ```

3. **Set up environment variables**:
   Create a `.env` file in the `apps/bot-sol-arbitrage/` directory:
   ```env
   HELIUS_RPC_URL=https://your-helius-endpoint.com
   PROFIT_THRESHOLD=0.1
   LOG_LEVEL=info
   MAX_RETRY_ATTEMPTS=3
   RETRY_DELAY_MS=1000
   ```

## Configuration

### Environment Variables

| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `HELIUS_RPC_URL` | Solana RPC endpoint URL | - | Yes |
| `PROFIT_THRESHOLD` | Minimum profit percentage for arbitrage | 0.1 | No |
| `LOG_LEVEL` | Logging level (debug, info, warn, error) | info | No |
| `MAX_RETRY_ATTEMPTS` | Maximum retry attempts for failed operations | 3 | No |
| `RETRY_DELAY_MS` | Delay between retry attempts (ms) | 1000 | No |

### Pool Configuration

Edit `src/config.ts` to add or modify trading pairs:

```typescript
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
        poolId: new PublicKey('HJPjoWUrhoZzkNfRpHuieeFk9WcZWjwy6Psj6AW6Vd'),
        enabled: true
    }
];
```

## Usage

### Development Mode

```bash
cd apps/bot-sol-arbitrage
pnpm dev
```

### Production Build

```bash
cd apps/bot-sol-arbitrage
pnpm build
pnpm start
```

### Docker (if available)

```bash
docker build -t crypto-arbitrage-bot .
docker run --env-file .env crypto-arbitrage-bot
```

## Troubleshooting

### Orca Pool Issues

If you encounter errors like:
```
[Orca:SOL-USDC-Orca] Failed to get pool info Error: Unable to fetch Whirlpool at address
```

This usually means the pool address is incorrect or the pool doesn't exist. To fix this:

1. **Validate Orca pools**:
   ```bash
   cd apps/bot-sol-arbitrage
   pnpm validate-orca
   ```

2. **Use the correct pool addresses** from the validation output

3. **Common Orca Whirlpool addresses**:
   - SOL-USDC: `HJPjoWUrhoZzkNfRpHuieeFk9WcZWjwy6Psj6AW6Vd`
   - SOL-USDT: `7qbRF6YsyGuLUVs6Y1q64bdVrfe4ZcUUz1JRdoVNUJnm`
   - JUP-USDC: `8HoQnePLqPj4M7PUDzfw8e3Ymdwgc7NLGnaTUapubyvu`

### RPC Connection Issues

If you see connection errors:

1. **Check your RPC URL**: Make sure `HELIUS_RPC_URL` is set correctly
2. **Use a reliable RPC**: Helius, QuickNode, or Alchemy are recommended
3. **Check rate limits**: Some RPC providers have rate limits

### Pool Not Found Errors

If pools are not found:

1. **Verify pool addresses**: Use the validation script
2. **Check if pools are active**: Some pools may be deprecated
3. **Update pool addresses**: Pool addresses can change over time

## Adding New DEXes

1. **Create a new DEX class** extending `BaseDex`:

```typescript
// src/dexes/NewDex.ts
import { BaseDex } from './BaseDex';
import { DexType, PoolInfo, PriceUpdate } from '../interfaces';

export class NewDex extends BaseDex {
    readonly name: DexType = 'NewDex';

    async getPoolInfo(poolConfig: { id: string; dex: DexType; poolId: PublicKey }): Promise<PoolInfo | null> {
        // Implement pool info retrieval
    }

    subscribeToPriceUpdates(poolInfo: PoolInfo, callback: (update: PriceUpdate) => void): void {
        // Implement price subscription
    }
}
```

2. **Register the DEX** in `ArbitrageBot.ts`:

```typescript
import { NewDex } from './dexes/NewDex';

private registerDexes(): void {
    this.dexes.set('NewDex', new NewDex(this.connection));
}
```

3. **Add the DEX type** to `interfaces.ts`:

```typescript
export type DexType = 'Raydium' | 'Orca' | 'Meteora' | 'NewDex';
```

## API Reference

### ArbitrageBot

Main bot class that orchestrates the arbitrage detection process.

#### Methods

- `start()`: Initialize and start the bot
- `stop()`: Gracefully stop the bot
- `getStatus()`: Get current bot status
- `getErrors()`: Get list of errors
- `getPriceManager()`: Get price manager instance

### PriceManager

Manages price updates and arbitrage detection logic.

#### Methods

- `handleNewPriceUpdate(update)`: Process new price updates
- `getPoolStatistics(poolId)`: Get statistics for a specific pool
- `getAllPoolStatistics()`: Get statistics for all pools
- `getArbitrageOpportunities()`: Get all detected arbitrage opportunities
- `clearOldData(maxAgeMs)`: Clean up old data

## Monitoring and Logging

The bot provides comprehensive logging with different levels:

- **DEBUG**: Detailed debugging information
- **INFO**: General operational information
- **WARN**: Warning messages
- **ERROR**: Error messages

### Status Reports

The bot automatically generates status reports every 30 seconds:

```
📊 Bot Status Report:
   Active pools: 2
   Total updates: 150
   Arbitrage opportunities found: 3
   Average profit: 0.2500%
   Errors recorded: 0
```

## Error Handling

The bot implements robust error handling:

- **Retry Logic**: Automatic retry with exponential backoff
- **Error Tracking**: Comprehensive error logging and tracking
- **Graceful Degradation**: Continues operation even if some pools fail
- **Network Resilience**: Handles network interruptions gracefully

## Performance Considerations

- **Memory Management**: Automatic cleanup of old data
- **Connection Pooling**: Efficient RPC connection management
- **Rate Limiting**: Built-in rate limiting for API calls
- **WebSocket Optimization**: Efficient WebSocket connection management

## Security

- **Environment Variables**: Sensitive data stored in environment variables
- **Input Validation**: Comprehensive input validation
- **Error Sanitization**: Errors are logged without exposing sensitive data
- **Connection Security**: Secure RPC connections

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## License

[Add your license information here]

## Support

For support and questions:
- Create an issue in the repository
- Check the documentation
- Review the code examples

## Disclaimer

This bot is for educational and research purposes. Trading cryptocurrencies involves significant risk. Always test thoroughly in a safe environment before using with real funds.
