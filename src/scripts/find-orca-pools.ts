import { Connection, PublicKey } from '@solana/web3.js';
import { AnchorProvider, Wallet } from '@coral-xyz/anchor';
import {
    WhirlpoolContext,
    buildWhirlpoolClient,
    ORCA_WHIRLPOOL_PROGRAM_ID
} from '@orca-so/whirlpools-sdk';
import { Keypair } from '@solana/web3.js';

const SOL_MINT = new PublicKey("So11111111111111111111111111111111111111112");
const USDC_MINT = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");

async function findOrcaPools() {
    try {
        const connection = new Connection(process.env.HELIUS_RPC_URL || 'https://api.mainnet-beta.solana.com', 'confirmed');
        const dummyWallet = new Wallet(Keypair.generate());
        const provider = new AnchorProvider(connection, dummyWallet, { commitment: "confirmed" });
        const ctx = WhirlpoolContext.withProvider(provider, ORCA_WHIRLPOOL_PROGRAM_ID);
        const client = buildWhirlpoolClient(ctx);

        console.log('🔍 Checking known SOL/USDC Whirlpool addresses...\n');

        // Known Orca SOL/USDC pool addresses to check
        const knownPools = [
            'Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE', // Original
            'HJPjoWUrhoZzkNfRpHuieeFk9WcZWjwy6PBjZ81ngndJ', // Current
            '8ekqKJ4X5eeWDDJ8gxqhFGN2UhzDhJ5Pq5bM4vHvFKxT', // Another possibility
            '7qbRF6YsyGuLUVs6Y1q64bdVrfe4ZcUUz1JRdoVNUJnm', // Alternative
            '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1', // Alternative
            '2AuTJDzqpz1mw6Cd6z7K3q3qKx9x8Q5yGXJXFJxDhQm1'  // Alternative
        ];

        for (const poolAddress of knownPools) {
            try {
                console.log(`\n🔍 Checking pool: ${poolAddress}`);
                const poolPubkey = new PublicKey(poolAddress);
                const accountInfo = await connection.getAccountInfo(poolPubkey);
                
                if (!accountInfo) {
                    console.log(`❌ Pool ${poolAddress} not found`);
                    continue;
                }

                const whirlpool = await client.getPool(poolPubkey);
                if (!whirlpool) {
                    console.log(`❌ Unable to parse pool ${poolAddress}`);
                    continue;
                }

                const data = whirlpool.getData();
                const tokenA = whirlpool.getTokenAInfo();
                const tokenB = whirlpool.getTokenBInfo();
                
                // Check if this is SOL/USDC
                const hasSol = tokenA.mint.equals(SOL_MINT) || tokenB.mint.equals(SOL_MINT);
                const hasUsdc = tokenA.mint.equals(USDC_MINT) || tokenB.mint.equals(USDC_MINT);
                
                if (hasSol && hasUsdc) {
                    console.log(`✅ VALID SOL/USDC POOL FOUND:`);
                    console.log(`   Address: ${poolAddress}`);
                    console.log(`   Token A: ${tokenA.mint.toString()} (${tokenA.decimals} decimals)`);
                    console.log(`   Token B: ${tokenB.mint.toString()} (${tokenB.decimals} decimals)`);
                    console.log(`   Liquidity: ${data.liquidity.toString()}`);
                    console.log(`   Sqrt Price: ${data.sqrtPrice.toString()}`);
                    console.log(`   Tick Current Index: ${data.tickCurrentIndex}`);
                    
                    // This is likely the main pool if it has high liquidity
                    if (data.liquidity.gt(new (require('bn.js'))(1000000))) {
                        console.log(`🎯 HIGH LIQUIDITY - This is likely the main trading pool!`);
                    }
                } else {
                    console.log(`❌ Not SOL/USDC pool - Token A: ${tokenA.mint.toString()}, Token B: ${tokenB.mint.toString()}`);
                }
            } catch (error) {
                console.error(`❌ Error checking pool ${poolAddress}:`, error);
            }
        }

        // Also check our current pool
        console.log('\n🔍 Checking our current configured pools...\n');
        
        const currentPools = [
            'Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE', // old one
            'HJPjoWUrhoZzkNfRpHuieeFk9WcZWjwy6PBjZ81ngndJ'  // current one
        ];

        for (const poolAddress of currentPools) {
            try {
                const poolPubkey = new PublicKey(poolAddress);
                const accountInfo = await connection.getAccountInfo(poolPubkey);
                if (accountInfo) {
                    const whirlpool = await client.getPool(poolPubkey);
                    if (whirlpool) {
                        const data = whirlpool.getData();
                        const tokenA = whirlpool.getTokenAInfo();
                        const tokenB = whirlpool.getTokenBInfo();
                        
                        console.log(`📊 Pool ${poolAddress}:`);
                        console.log(`   Token A: ${tokenA.mint.toString()}`);
                        console.log(`   Token B: ${tokenB.mint.toString()}`);
                        console.log(`   Liquidity: ${data.liquidity.toString()}`);
                        console.log(`   Sqrt Price: ${data.sqrtPrice.toString()}`);
                        console.log('');
                    }
                } else {
                    console.log(`❌ Pool ${poolAddress} not found`);
                }
            } catch (error) {
                console.error(`Error checking pool ${poolAddress}:`, error);
            }
        }

    } catch (error) {
        console.error('Error finding Orca pools:', error);
    }
}

// Run the script
findOrcaPools().catch(console.error);
