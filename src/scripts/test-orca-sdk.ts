import { Connection, PublicKey, Keypair } from '@solana/web3.js';
import { AnchorProvider, Wallet } from '@coral-xyz/anchor';
import {
    WhirlpoolContext,
    buildWhirlpoolClient,
    ORCA_WHIRLPOOL_PROGRAM_ID
} from '@orca-so/whirlpools-sdk';

async function testOrcaSDK() {
    console.log('🧪 Testing Orca SDK...');
    
    // Use a public RPC for testing
    const connection = new Connection('https://api.mainnet-beta.solana.com', 'confirmed');
    
    // Create a dummy wallet for the provider
    const dummyWallet = new Wallet(Keypair.generate());
    const provider = new AnchorProvider(connection, dummyWallet, { commitment: "confirmed" });
    
    // Create Whirlpool context
    const ctx = WhirlpoolContext.withProvider(provider, ORCA_WHIRLPOOL_PROGRAM_ID);
    const client = buildWhirlpoolClient(ctx);
    
    // Test pool address
    const poolAddress = 'Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE';
    const poolPublicKey = new PublicKey(poolAddress);
    
    console.log(`Testing pool address: ${poolAddress}`);
    
    try {
        // First, check if the account exists
        console.log('1. Checking if account exists...');
        const accountInfo = await connection.getAccountInfo(poolPublicKey);
        
        if (!accountInfo) {
            console.log('❌ Account does not exist');
            return;
        }
        
        console.log('✅ Account exists');
        console.log(`   Owner: ${accountInfo.owner.toString()}`);
        console.log(`   Data length: ${accountInfo.data.length} bytes`);
        console.log(`   Lamports: ${accountInfo.lamports}`);
        
        // Check if it's owned by Orca program
        if (accountInfo.owner.toString() === ORCA_WHIRLPOOL_PROGRAM_ID.toString()) {
            console.log('✅ Account is owned by Orca Whirlpool program');
        } else {
            console.log('❌ Account is NOT owned by Orca Whirlpool program');
            return;
        }
        
        // Try to get the pool using the SDK
        console.log('2. Attempting to fetch pool using Orca SDK...');
        const whirlpool = await client.getPool(poolPublicKey);
        
        if (!whirlpool) {
            console.log('❌ Whirlpool not found using SDK');
            return;
        }
        
        console.log('✅ Successfully fetched whirlpool using SDK');
        
        // Get token info
        const tokenAInfo = whirlpool.getTokenAInfo();
        const tokenBInfo = whirlpool.getTokenBInfo();
        
        console.log('Token A Info:');
        console.log(`   Mint: ${tokenAInfo.mint.toString()}`);
        console.log(`   Decimals: ${tokenAInfo.decimals}`);
        
        console.log('Token B Info:');
        console.log(`   Mint: ${tokenBInfo.mint.toString()}`);
        console.log(`   Decimals: ${tokenBInfo.decimals}`);
        
        console.log('🎉 Orca SDK test completed successfully!');
        
    } catch (error) {
        console.error('❌ Error during Orca SDK test:', error);
        
        if (error instanceof Error) {
            console.error(`Error name: ${error.name}`);
            console.error(`Error message: ${error.message}`);
            if (error.stack) {
                console.error(`Error stack: ${error.stack}`);
            }
        }
    }
}

if (require.main === module) {
    testOrcaSDK().catch(console.error);
}
