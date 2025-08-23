import { Keypair, Connection, SystemProgram, Transaction } from "@solana/web3.js";

// Connect to local Solana validator (test network)
const connection = new Connection("http://127.0.0.1:8899");

async function main() {
    // Generate a new keypair for the user/payer account
    const keypair = Keypair.generate();
    // Generate a keypair for the data account we'll create
    const dataAccount = new Keypair();

    console.log("Generated new keypair:");
    console.log("Public Key:", keypair.publicKey.toBase58());
    
    // Request 5 SOL from the test network faucet
    const signature = await connection.requestAirdrop(keypair.publicKey, 5000000000);
    await connection.confirmTransaction(signature);
    
    // Check the balance to confirm airdrop succeeded
    const balance = await connection.getBalance(keypair.publicKey);
    console.log("Balance:", balance);

    // Create instruction to allocate a new account on-chain
    const instruction = SystemProgram.createAccount({
        fromPubkey: keypair.publicKey,        // Account paying for creation
        newAccountPubkey: dataAccount.publicKey, // New account to create
        lamports: 1000000000,                 // 1 SOL to fund the new account
        space: 8,                            // 8 bytes of storage space
        programId: SystemProgram.programId,   // Owner program (system program)
    });

    // Build and send the transaction
    const tx = new Transaction().add(instruction);
    tx.feePayer = keypair.publicKey;                                    // Who pays transaction fees
    tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash; // Recent blockhash for tx validity
    tx.sign(keypair, dataAccount);                                      // Sign with both keypairs
    await connection.sendTransaction(tx, [keypair, dataAccount]);

    console.log("Data account created with public key:", dataAccount.publicKey.toBase58());
}

main()