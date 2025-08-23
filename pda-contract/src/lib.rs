use solana_program::{
    account_info::{AccountInfo, next_account_info},
    entrypoint,
    entrypoint::ProgramResult,
    program::invoke_signed,
    pubkey::Pubkey,
    system_instruction::create_account,
};

entrypoint!(process_instruction);

/// PDAs are accounts that are owned by programs but don't have private keys
/// They're derived deterministically from seeds and the program ID
pub fn process_instruction(
    program_id: &Pubkey,
    accounts: &[AccountInfo],
    instruction_data: &[u8],
) -> ProgramResult {
    // Extract the three required accounts in order
    let iter = &mut accounts.iter();
    let pda = next_account_info(iter)?; // PDA account to be created
    let user_acc = next_account_info(iter)?; // User's account (payer & signer)
    let system_program = next_account_info(iter)?; // System program for account creation

    // Define seeds for PDA derivation: user's pubkey + "user" string
    // This ensures each user gets a unique PDA
    let seeds = &[user_acc.key.as_ref(), b"user"];

    // Create instruction to allocate a new account on-chain
    // Parameters: payer, new_account, lamports, space, owner
    let ix = create_account(user_acc.key, pda.key, 1_000_000, 0, program_id);

    // Execute the instruction with PDA signature authority
    // invoke_signed allows the program to sign on behalf of the PDA
    invoke_signed(&ix, accounts, &[seeds])?;

    Ok(())
}
