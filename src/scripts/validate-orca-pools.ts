import { Connection, PublicKey } from '@solana/web3.js';
import { printAvailableOrcaPools, getOrcaPoolInfo, generatePoolConfig } from '../utils/orca-helper';

// This script helps validate Orca pool addresses and provides configuration snippets

async function validateOrcaPool(address: string) {
    const connection = new Connection('https://api.mainnet-beta.solana.com', 'confirmed');
    
    try {
        const publicKey = new PublicKey(address);
        const accountInfo = await connection.getAccountInfo(publicKey);
        
        if (!accountInfo) {
            console.log(`❌ Account does not exist: ${address}`);
            return;
        }
        
        console.log(`✅ Account exists: ${address}`);
        console.log(`   Owner: ${accountInfo.owner.toString()}`);
        console.log(`   Data length: ${accountInfo.data.length} bytes`);
        console.log(`   Lamports: ${accountInfo.lamports}`);
        
        // Check if it's owned by Orca Whirlpool program
        const ORCA_WHIRLPOOL_PROGRAM_ID = 'whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc';
        if (accountInfo.owner.toString() === ORCA_WHIRLPOOL_PROGRAM_ID) {
            console.log(`✅ This is a valid Orca Whirlpool account!`);
        } else {
            console.log(`❌ This is NOT an Orca Whirlpool account`);
        }
        
    } catch (error) {
        console.log(`❌ Invalid address: ${address}`);
        console.log(`   Error: ${error}`);
    }
}

async function main() {
    console.log('🔍 Orca Pool Validator');
    console.log('=====================\n');
    
    // Print all available pools
    printAvailableOrcaPools();
    
    console.log('\n🔧 Configuration Generator');
    console.log('=========================\n');
    
    // Generate config for SOL-USDC
    const solUsdcConfig = generatePoolConfig('SOL-USDC');
    if (solUsdcConfig) {
        console.log('SOL-USDC Configuration:');
        console.log(solUsdcConfig);
        console.log('');
    }
    
    // Validate the old (incorrect) address
    console.log('🔍 Validating old address:');
    await validateOrcaPool('Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE');
    
    console.log('\n🔍 Validating new address:');
    await validateOrcaPool('HJPjoWUrhoZzkNfRpHuieeFk9WcZWjwy6Psj6AW6Vd');
    
    console.log('\n📝 Usage Instructions:');
    console.log('1. Use the configuration snippet above in your config.ts file');
    console.log('2. Make sure your HELIUS_RPC_URL is set in your .env file');
    console.log('3. Run the bot with: pnpm dev');
}

if (require.main === module) {
    main().catch(console.error);
}
