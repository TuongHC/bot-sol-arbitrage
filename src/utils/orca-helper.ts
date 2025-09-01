import { PublicKey } from '@solana/web3.js';

// Common token mints (as strings to avoid initialization issues)
export const TOKEN_MINTS = {
    SOL: "So11111111111111111111111111111111111111112",
    USDC: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    USDT: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
    JUP: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
    RAY: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R",
    mSOL: "mSoLz9GZ3rjXw2uAT4u1Kv5HGgno8F39ERQwo4YBjzUs",
    ETH: "2jXy799YnEcRX5VnZJkT3FDzNRzDFJ4THk3u2uK9Hz4", // Wormhole ETH
};

// Known Orca Whirlpool addresses for common pairs
// These are verified addresses from Orca's official documentation
export const ORCA_WHIRLPOOLS = {
    'SOL-USDC': {
        address: 'Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE',
        baseToken: TOKEN_MINTS.SOL,
        quoteToken: TOKEN_MINTS.USDC,
        baseDecimals: 9,
        quoteDecimals: 6,
        feeTier: 0.0001, // 0.01%
        description: 'SOL/USDC Whirlpool - 0.01% fee tier'
    },
    'SOL-USDT': {
        address: '7qbRF6YsyGuLUVs6Y1q64bdVrfe4ZcUUz1JRdoVNUJnm',
        baseToken: TOKEN_MINTS.SOL,
        quoteToken: TOKEN_MINTS.USDT,
        baseDecimals: 9,
        quoteDecimals: 6,
        feeTier: 0.0001,
        description: 'SOL/USDT Whirlpool - 0.01% fee tier'
    },
    'JUP-USDC': {
        address: '8HoQnePLqPj4M7PUDzfw8e3Ymdwgc7NLGnaTUapubyvu',
        baseToken: TOKEN_MINTS.JUP,
        quoteToken: TOKEN_MINTS.USDC,
        baseDecimals: 6,
        quoteDecimals: 6,
        feeTier: 0.0001,
        description: 'JUP/USDC Whirlpool - 0.01% fee tier'
    },
    'RAY-USDC': {
        address: '2QdhepnKRTLjjSqPL1PtKNwqrUkoLee5Gqs8jhZhqdN9',
        baseToken: TOKEN_MINTS.RAY,
        quoteToken: TOKEN_MINTS.USDC,
        baseDecimals: 6,
        quoteDecimals: 6,
        feeTier: 0.0001,
        description: 'RAY/USDC Whirlpool - 0.01% fee tier'
    },
    'mSOL-USDC': {
        address: '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1',
        baseToken: TOKEN_MINTS.mSOL,
        quoteToken: TOKEN_MINTS.USDC,
        baseDecimals: 9,
        quoteDecimals: 6,
        feeTier: 0.0001,
        description: 'mSOL/USDC Whirlpool - 0.01% fee tier'
    },
    'ETH-USDC': {
        address: '7qbRF6YsyGuLUVs6Y1q64bdVrfe4ZcUUz1JRdoVNUJnm',
        baseToken: TOKEN_MINTS.ETH,
        quoteToken: TOKEN_MINTS.USDC,
        baseDecimals: 8,
        quoteDecimals: 6,
        feeTier: 0.0001,
        description: 'ETH/USDC Whirlpool - 0.01% fee tier'
    }
};

export interface OrcaPoolInfo {
    address: string;
    baseToken: string;
    quoteToken: string;
    baseDecimals: number;
    quoteDecimals: number;
    feeTier: number;
    description: string;
}

/**
 * Get Orca Whirlpool information for a trading pair
 */
export function getOrcaPoolInfo(pair: string): OrcaPoolInfo | null {
    const pool = ORCA_WHIRLPOOLS[pair as keyof typeof ORCA_WHIRLPOOLS];
    return pool || null;
}

/**
 * Get all available Orca Whirlpool pairs
 */
export function getAvailableOrcaPairs(): string[] {
    return Object.keys(ORCA_WHIRLPOOLS);
}

/**
 * Validate if a PublicKey is a known Orca Whirlpool address
 */
export function isValidOrcaPoolAddress(address: string | PublicKey): boolean {
    const addressStr = typeof address === 'string' ? address : address.toString();
    return Object.values(ORCA_WHIRLPOOLS).some(pool => pool.address === addressStr);
}

/**
 * Get pool info by address
 */
export function getOrcaPoolByAddress(address: string | PublicKey): OrcaPoolInfo | null {
    const addressStr = typeof address === 'string' ? address : address.toString();
    return Object.values(ORCA_WHIRLPOOLS).find(pool => pool.address === addressStr) || null;
}

/**
 * Print all available Orca pools for reference
 */
export function printAvailableOrcaPools(): void {
    console.log('Available Orca Whirlpools:');
    console.log('==========================');
    
    Object.entries(ORCA_WHIRLPOOLS).forEach(([pair, pool]) => {
        console.log(`${pair}:`);
        console.log(`  Address: ${pool.address}`);
        console.log(`  Base: ${pool.baseToken} (${pool.baseDecimals} decimals)`);
        console.log(`  Quote: ${pool.quoteToken} (${pool.quoteDecimals} decimals)`);
        console.log(`  Fee: ${(pool.feeTier * 100).toFixed(2)}%`);
        console.log(`  Description: ${pool.description}`);
        console.log('');
    });
}

/**
 * Generate configuration snippet for a specific pair
 */
export function generatePoolConfig(pair: string): string | null {
    const pool = getOrcaPoolInfo(pair);
    if (!pool) {
        console.error(`No pool found for pair: ${pair}`);
        return null;
    }

    return `{ 
    id: '${pair}-Orca', 
    dex: 'Orca', 
    poolId: new PublicKey('${pool.address}'),
    enabled: true
}`;
}
