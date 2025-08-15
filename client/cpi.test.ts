import {expect, test} from "bun:test";
import { LiteSVM } from "litesvm";
import { Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction } from "@solana/web3.js";
import * as path from "path";

test("CPI contract test", async () => {
   // Set up local Solana blockchain simulator
   const svm = new LiteSVM();
   
   // Create unique addresses for both programs
   let doubleContract = PublicKey.unique();  // The program that does the actual math
   let cpiContract = PublicKey.unique();     // The program that makes CPI calls
   
   // Load both programs into the simulator
   const programPath = path.join(import.meta.dir, "./double.so");
   svm.addProgramFromFile(doubleContract, programPath);

   const cpiProgramPath = path.join(import.meta.dir, "./cpi.so");
   svm.addProgramFromFile(cpiContract, cpiProgramPath);

   // Create accounts for testing
   let userAccount = new Keypair();  // Pays for transactions
   let dataAccount = new Keypair();  // Stores the counter data
   svm.airdrop(userAccount.publicKey, BigInt(1000000000)); // Fund user with 1 SOL

   // Create the data account on-chain (owned by double contract)
   createDataAccountOnChain(svm, dataAccount, userAccount, doubleContract);

  // Function that calls the CPI contract (which then calls the double contract)
  function doubleIt(){
     // Create instruction to call the CPI contract
     let ix = new TransactionInstruction({
       keys: [
           { pubkey: dataAccount.publicKey, isSigner: true, isWritable: true },   // Data to modify
           { pubkey: doubleContract, isSigner: false, isWritable: false }         // Address of target program
       ],
       programId: cpiContract,    // We're calling the CPI contract, not the double contract directly
       data: Buffer.from([])      // No instruction data needed
   });

   // Build and execute the transaction
   let transaction = new Transaction().add(ix); 
   transaction.recentBlockhash = svm.latestBlockhash();
   transaction.feePayer = userAccount.publicKey;
   transaction.sign(userAccount, dataAccount);

   svm.sendTransaction(transaction);
   svm.expireBlockhash()  // Force new blockhash for next transaction
  }

  // Call the CPI contract 4 times
  // Each call: CPI contract → double contract → counter gets doubled
  // Expected flow: 0 → 1 → 2 → 4 → 8
  doubleIt();  // 0 → 1
  doubleIt();  // 1 → 2
  doubleIt();  // 2 → 4
  doubleIt();  // 4 → 8

   // Verify the final result by reading account data directly
   const dataAccountData = svm.getAccount(dataAccount.publicKey);
   
   // The counter is stored as a u32 (4 bytes) in little-endian format
   // Value 8 = [8, 0, 0, 0] in bytes
   expect(dataAccountData?.data[0]).toBe(8);  // Least significant byte
   expect(dataAccountData?.data[1]).toBe(0);
   expect(dataAccountData?.data[2]).toBe(0);
   expect(dataAccountData?.data[3]).toBe(0);  // Most significant byte

});

// Helper function to create the data account on-chain
// This account will store the counter value and be owned by the double contract
function createDataAccountOnChain(svm: LiteSVM, dataAccount: Keypair, payer: Keypair, contractPubkey: PublicKey) {
    const blockhash = svm.latestBlockhash();
    
    // Create account instruction - this is standard Solana account creation
    let ixs = [
        SystemProgram.createAccount({
        fromPubkey: payer.publicKey,           // Who pays for the account creation
        newAccountPubkey: dataAccount.publicKey, // The new account being created
        lamports: Number(svm.minimumBalanceForRentExemption(BigInt(4))), // Rent exemption for 4 bytes
        space: 4,                              // 4 bytes to store a u32 counter
        programId: contractPubkey              // Double contract will own this account
        })
    ];

  // Build and execute the account creation transaction
  const tx = new Transaction();
  tx.recentBlockhash = blockhash;
  tx.feePayer = payer.publicKey;
  tx.add(...ixs);
  tx.sign(payer, dataAccount)  // Both payer and new account must sign
    svm.sendTransaction(tx);
}