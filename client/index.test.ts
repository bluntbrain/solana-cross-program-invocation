import * as path from "path";
import {
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction
} from "@solana/web3.js";
import { LiteSVM } from "litesvm";
import { expect, test, describe, beforeEach } from "bun:test";
import { deserialize } from "borsh";
import * as borsh from "borsh";

// Define the same schema as in the Rust program for data serialization/deserialization
class CounterState {
  count: number;
  
  constructor(count: number) {
    this.count = count;
  }
  
  // Borsh schema must match the Rust struct exactly
  static schema: borsh.Schema = {
    struct: {
      count: 'u32'  // 32-bit unsigned integer
    }
  };
}

describe("Counter Program Tests", () => {
  let svm: LiteSVM;        // Local Solana blockchain simulator
  let programId: PublicKey; // Our counter program's address
  let dataAccount: Keypair; // Account that stores counter data
  let userAccount: Keypair; // Account that pays for transactions

  const programPath = path.join(import.meta.dir, "./double.so");

  beforeEach(() => {
    // Initialize fresh test environment for each test
    svm = new LiteSVM();
    
    // Generate unique program ID and load our compiled program
    programId = PublicKey.unique();
    svm.addProgramFromFile(programId, programPath);
    
    // Create accounts for data storage and user transactions
    dataAccount = new Keypair();
    userAccount = new Keypair();

    // Fund user account with 1 SOL for transaction fees
    svm.airdrop(userAccount.publicKey, BigInt(LAMPORTS_PER_SOL));
    
    // Create data account owned by our program (4 bytes for u32 counter)
    let ix = SystemProgram.createAccount({
      fromPubkey: userAccount.publicKey,
      newAccountPubkey: dataAccount.publicKey,
      lamports: Number(svm.minimumBalanceForRentExemption(BigInt(4))),
      space: 4,  // 4 bytes for u32 counter
      programId
    });
    let tx = new Transaction().add(ix);
    tx.recentBlockhash = svm.latestBlockhash();
    tx.sign(userAccount, dataAccount);
    svm.sendTransaction(tx);
  });

  test("double counter value makes it 1 for the first time", () => {
    // Create instruction to call our counter program
    const instruction = new TransactionInstruction({
      programId,
      keys: [
        { pubkey: dataAccount.publicKey, isSigner: true, isWritable: true }
      ],
      data: Buffer.from([])  // No instruction data needed
    });
    
    // Build and execute transaction
    const transaction = new Transaction().add(instruction);
    transaction.recentBlockhash = svm.latestBlockhash();
    transaction.feePayer = userAccount.publicKey;
    transaction.sign(dataAccount, userAccount);
    let txn = svm.sendTransaction(transaction);

    // Read and verify the updated counter value
    const updatedAccountData = svm.getAccount(dataAccount.publicKey);
    if (!updatedAccountData) {
      throw new Error("Account not found");
    }
    const updatedCounter = deserialize(CounterState.schema, updatedAccountData.data);
    if (!updatedCounter) {
      throw new Error("Counter not found");
    }
    //@ts-ignore
    expect(updatedCounter.count).toBe(1);  // First call: 0 -> 1
  });

  test("double counter value makes it 8 after 4 times", async () => {

    function doubleCounter() {
      // Create instruction to call our counter program
      const instruction = new TransactionInstruction({
        programId,
        keys: [
          { pubkey: dataAccount.publicKey, isSigner: false, isWritable: true }
        ],
        data: Buffer.from([])  // No instruction data needed
      });
      
      // Create and execute the transaction
      let transaction = new Transaction().add(instruction);
      transaction.recentBlockhash = svm.latestBlockhash();

      transaction.feePayer = userAccount.publicKey;
      transaction.sign(dataAccount, userAccount);
      svm.sendTransaction(transaction);
      svm.expireBlockhash();  // Force new blockhash for next transaction
    }

    // Call counter program 4 times: 0 -> 1 -> 2 -> 4 -> 8
    doubleCounter();  // 0 -> 1
    doubleCounter();  // 1 -> 2
    doubleCounter();  // 2 -> 4
    doubleCounter();  // 4 -> 8
    
    // Verify final counter value is 8
    const updatedAccountData = svm.getAccount(dataAccount.publicKey);
    if (!updatedAccountData) {
      throw new Error("Account not found");
    }
    const updatedCounter = deserialize(CounterState.schema, updatedAccountData.data);
    if (!updatedCounter) {
      throw new Error("Counter not found");
    }
    //@ts-ignore
    expect(updatedCounter.count).toBe(8);
  });
});